import React,{useState} from 'react';

export default function SupportStatus({api,connected}){
 const [status,setStatus]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function check(){
  setBusy(true);setError('');
  try{setStatus(await api('support/status'));}
  catch(failure){setStatus(null);setError(failure.message);}
  finally{setBusy(false);}
 }
 function download(){
  if(!status)return;
  const report={created:new Date().toISOString(),workspaceSocket:connected?'connected':'disconnected',...status};
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='goodstuff-work-support.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section><h2>Connection and support</h2>
  <p>Workspace connection · {connected?'Connected':'Disconnected'}</p>
  <button type="button" className="secondary" disabled={busy} onClick={()=>void check()}>{busy?'Checking…':'Check host status'}</button>
  {error&&<p role="alert">{error}</p>}
  {status&&<><p>Version {status.version} · {status.platform} · {status.architecture}</p>
   <p>Memory {status.memoryMB} MB · Running tasks {status.runningTasks} · Paired phones {status.pairedPhones}</p>
   <p>Installed agents {status.agents.filter(agent=>agent.installed).map(agent=>agent.name).join(', ')||'None'}</p>
   <button type="button" className="secondary" onClick={download}>Export support report</button>
   <p className="sub">The report contains system status and agent names. It excludes chat messages and credentials.</p>
  </>}
 </section>;
}
