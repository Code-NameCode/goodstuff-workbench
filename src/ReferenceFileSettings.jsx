import React,{useEffect,useState} from 'react';

export default function ReferenceFileSettings({api}){
 const [settings,setSettings]=useState(null),[value,setValue]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  api('settings/reference-files').then(result=>{
   if(active){setSettings(result);setValue(String(result.limitMB));}
  }).catch(failure=>{if(active)setError(failure.message);});
  return ()=>{active=false;};
 },[api]);
 async function save(event){
  event.preventDefault();setBusy(true);setMessage('');setError('');
  try{
   const result=await api('settings/reference-files','POST',{limitMB:Number(value)});
   setSettings(result);setValue(String(result.limitMB));setMessage('Reference file size saved.');
  }catch(failure){setError(failure.message);}
  finally{setBusy(false);}
 }
 return <section>
  <h3>Project references</h3>
  <p className="sub">Applies to project files added with @ or Send to Agent. Large files are sent as excerpts with a link to the project file.</p>
  {settings&&<form onSubmit={save}>
   <label>Reference file size limit (MB)<input type="number" required min="1" max={settings.maxMB} step="1" value={value} onChange={event=>{setValue(event.target.value);setMessage('');}}/></label>
   <button className="secondary" disabled={busy||!value||Number(value)===settings.limitMB}>Save reference limit</button>
  </form>}
  {message&&<p role="status" className="sub">{message}</p>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
