import React,{useState} from 'react';
import {Code2,FolderOpen} from 'lucide-react';

export default function FileOpenActions({target,api,fail,files=false}){
 const [busy,setBusy]=useState(false);
 if(!['127.0.0.1','localhost','[::1]'].includes(window.location.hostname))return null;
 async function open(action){
  setBusy(true);
  try{await api(files?'files/reveal':'artifacts/open','POST',{...target,action});}
  catch(error){fail(error);}
  finally{setBusy(false);}
 }
 return <div className="file-open-actions" role="group" aria-label={files?'File actions':'Open artifact'}>
  {!files&&<button type="button" className="secondary" disabled={busy} onClick={()=>open('vscode')}><Code2 size={14} aria-hidden="true"/>Open in VS Code</button>}
  <button type="button" className="secondary" disabled={busy} onClick={()=>open('explorer')}><FolderOpen size={14} aria-hidden="true"/>Open in File Explorer</button>
 </div>;
}
