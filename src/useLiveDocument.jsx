import {useState,useRef,useEffect,useCallback} from 'react';
import {useReferences} from './ReferenceContext.jsx';
export function useLiveDocument({projectId,tabId,api,fail}){
 const bus=useReferences(),[doc,D]=useState(null),latest=useRef(null),timer=useRef(null),queue=useRef(Promise.resolve()),sent=useRef('');
 const editorId=tabId;
 function put(d){latest.current=d;D(d)}
 const fetchDoc=useCallback(path=>api('files?project='+encodeURIComponent(projectId)+'&path='+encodeURIComponent(path)),[api,projectId]);
 const flush=useCallback(async()=>{
  clearTimeout(timer.current);const d=latest.current;if(!d||!d.dirty||d.type!=='file'||d.path.split(/[\\/]/).some(x=>x.startsWith('.')||/\.(pem|key|p12|pfx)$/i.test(x)))return;
  const key=d.path+'\0'+d.hash+'\0'+d.content;if(key===sent.current)return queue.current;
  sent.current=key;
  const task=queue.current.catch(()=>{}).then(()=>api('pair/edit','POST',{projectId,path:d.path,editorId,base:d.base,baseHash:d.hash,content:d.content}));
  queue.current=task.catch(e=>{if(sent.current===key)sent.current='';throw e;});return queue.current;
 },[api,projectId,editorId]);
 useEffect(()=>bus.registerFlush(editorId,flush,projectId),[bus.registerFlush,editorId,flush,projectId]);
 useEffect(()=>()=>{clearTimeout(timer.current);flush().catch(()=>{})},[flush]);
 async function open(path,{force=false}={}){
  const prev=latest.current;if(!force&&prev?.dirty&&!confirm('Discard unsaved editor changes?'))return false;
  try{
   if(prev?.dirty){clearTimeout(timer.current);await queue.current.catch(()=>{});await api('pair/discard','POST',{projectId,path:prev.path,editorId});}
   const d=await fetchDoc(path);if(d.type==='directory')throw Error('Select a file');sent.current='';
   let recovered=null;if(d.type==='file'&&!force)recovered=await api('pair/draft?project='+encodeURIComponent(projectId)+'&path='+encodeURIComponent(path)+'&editor='+encodeURIComponent(editorId)).catch(()=>null);
   const hasDraft=typeof recovered?.content==='string';put({...d,path,base:d.content,content:hasDraft?recovered.content:d.content,dirty:hasDraft,conflict:!!recovered?.conflict});
   if(hasDraft)sent.current=path+'\0'+d.hash+'\0'+recovered.content;return true;
  }catch(e){fail(e);return false}
 }
 function change(content){const d=latest.current;if(!d||d.type!=='file')return;const dirty=content!==d.base;put({...d,content,dirty});clearTimeout(timer.current);if(dirty){timer.current=setTimeout(()=>flush().catch(fail),350);}else{sent.current='';queue.current.catch(()=>{}).then(()=>api('pair/discard','POST',{projectId,path:d.path,editorId})).catch(fail)}}
 async function save(){const d=latest.current;if(!d?.dirty)return;try{await flush();const r=await api('files','PUT',{project:projectId,path:d.path,editorId,content:d.content,baseHash:d.hash});const current=latest.current;if(current?.path===d.path){put({...current,hash:r.hash,base:d.content,dirty:current.content!==d.content,conflict:false});sent.current='';if(current.content!==d.content)await flush();}}catch(e){fail(e);put({...latest.current,conflict:/changed on disk/i.test(e.message)||latest.current.conflict})}}
 useEffect(()=>{let live=true;const check=async()=>{const d=latest.current;if(!d?.path||d.type!=='file')return;try{const fresh=await fetchDoc(d.path);if(!live||latest.current?.path!==d.path)return;const current=latest.current;if(fresh.hash&&fresh.hash!==current.hash){if(current.dirty){if(!current.conflict)put({...current,conflict:true})}else{put({...fresh,path:current.path,base:fresh.content,dirty:false,conflict:false});sent.current='';}}}catch{}};const id=setInterval(check,2200);return()=>{live=false;clearInterval(id)}},[fetchDoc]);
 async function reload(){const d=latest.current;if(!d)return;if((d.dirty||d.conflict)&&!confirm('Discard the local draft and reload from disk?'))return;clearTimeout(timer.current);await queue.current.catch(()=>{});await api('pair/discard','POST',{projectId,path:d.path,editorId});return open(d.path,{force:true});}
 async function reset(){const d=latest.current;if(!d)return;clearTimeout(timer.current);await queue.current.catch(()=>{});if(d.dirty)await api('pair/discard','POST',{projectId,path:d.path,editorId});sent.current='';put(null);}
 return {doc,open,change,save,flush,reload,reset,getDoc:()=>latest.current};
}
