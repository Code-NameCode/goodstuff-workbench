import React,{useEffect,useRef,useState} from 'react';
import {Globe,Play,Square} from 'lucide-react';

export default function ProjectPreviewActions({projectId,path,active,api,onOpen,fail}){
 const local=['127.0.0.1','localhost','[::1]'].includes(window.location.hostname);
 const [status,setStatus]=useState(null),[busy,setBusy]=useState(false),[openOnReady,setOpenOnReady]=useState(false);
 const revision=useRef(0),pendingAction=useRef(false);
 const state=status?.state;

 useEffect(()=>{
  if(!local||!active)return;
  let live=true;
  async function refresh(){
   if(pendingAction.current)return;
   const version=++revision.current;
   try{
    const result=await api('project-preview?project='+encodeURIComponent(projectId));
    if(live&&version===revision.current)setStatus(result);
   }catch{}
  }
  refresh();
  const timer=setInterval(refresh,1000);
  return()=>{live=false;clearInterval(timer);};
 },[local,active,api,projectId]);

 useEffect(()=>{
  if(!openOnReady)return;
  if(!active||state==='failed'||state==='stopped'||state==='stopping'){setOpenOnReady(false);return;}
  if(state==='running'&&status.url){setOpenOnReady(false);onOpen(status.url);}
 },[active,state,status,onOpen,openOnReady]);

 async function action(name){
  pendingAction.current=true;
  revision.current++;
  setBusy(true);
  try{
   const result=await api('project-preview','POST',{action:name,projectId,path});
   if(name==='open'){onOpen(result.url);return;}
   setStatus(result);
   setOpenOnReady(name==='start'&&['starting','running'].includes(result.state));
  }catch(error){fail(error);}
  finally{pendingAction.current=false;setBusy(false);}
 }

 if(!local)return null;
 const working=state==='starting'||state==='running'||state==='stopping';
 return <div className="project-preview-actions" role="group" aria-label="Project preview">
  <button type="button" className="secondary" disabled={busy||state==='starting'||state==='stopping'} onClick={()=>action('open')}><Globe size={14} aria-hidden="true"/>Open in browser</button>
  {status?.framework&&(working?<button type="button" className="secondary" disabled={busy||state==='stopping'} onClick={()=>action('stop')}><Square size={14} aria-hidden="true"/>Stop server</button>:<button type="button" className="secondary" disabled={busy} onClick={()=>action('start')}><Play size={14} aria-hidden="true"/>Start server</button>)}
  {working&&<span role="status">{state==='starting'?'Starting…':state==='stopping'?'Stopping…':'Server running'}</span>}
  {status?.error&&<details className="project-preview-error"><summary>Server stopped</summary><pre>{status.error}</pre></details>}
 </div>;
}
