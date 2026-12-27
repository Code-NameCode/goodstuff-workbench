import React,{useEffect,useState} from 'react';

export default function GitHubCredentials({api,onChange}){
 const [connection,setConnection]=useState(null),[token,setToken]=useState(''),[editing,setEditing]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function refresh(){const list=await api('connections');setConnection(list.find(item=>item.id==='github'));}
 useEffect(()=>{refresh().catch(failure=>setError(failure.message));},[]);
 async function save(event){
  event.preventDefault();setBusy(true);setError('');
  try{await api('connections/token','POST',{id:'github',token});setToken('');setEditing(false);await refresh();onChange?.();}
  catch(failure){setError(failure.message);}finally{setBusy(false);}
 }
 async function disconnect(){
  if(!confirm('Disconnect the saved GitHub account?'))return;
  setBusy(true);setError('');
  try{await api('connections/disconnect','POST',{id:'github'});await refresh();onChange?.();}
  catch(failure){setError(failure.message);}finally{setBusy(false);}
 }
 return <div className="github-credentials">
  <p>{connection?.connected?'Connected to GitHub'+(connection.account?' as '+connection.account:'')+'.':'Connect GitHub to authenticate pushes from Workbench.'}</p>
  {connection&&!connection.secureStorage&&<p role="alert">Secure storage is unavailable. Open the packaged desktop app to save a GitHub token.</p>}
  {!editing&&<div className="overview-controls"><button type="button" className="secondary" disabled={!connection?.secureStorage||busy} onClick={()=>setEditing(true)}>{connection?.connected?'Update GitHub token':'Connect GitHub'}</button>{connection?.connected&&<button type="button" className="secondary" disabled={busy} onClick={disconnect}>Disconnect</button>}</div>}
  {editing&&<form className="overview-form" onSubmit={save}>
   <p className="sub">Create a GitHub personal access token with Contents read and write access to this repository. GitHub may require organization approval.</p>
   <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer" onClick={event=>{if(window.workbenchDesktop){event.preventDefault();window.workbenchDesktop.openExternal('https://github.com/settings/personal-access-tokens/new');}}}>Create a GitHub token</a>
   <label>Personal access token<input type="password" autoComplete="new-password" required value={token} onChange={event=>setToken(event.target.value)}/></label>
   <div className="overview-controls"><button className="primary" disabled={busy}>{busy?'Connecting…':'Save and connect'}</button><button type="button" className="secondary" onClick={()=>{setToken('');setEditing(false);setError('');}}>Cancel</button></div>
  </form>}
  {error&&<p role="alert" className="overview-feedback">{error}</p>}
 </div>;
}
