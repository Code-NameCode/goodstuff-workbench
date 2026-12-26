import React,{useEffect,useId,useState} from 'react';
import {Check,ChevronRight,KeyRound,Plug,Search,X} from 'lucide-react';
import {connectionFrom,listModels,presets,publicCatalog,startOpenRouterLogin} from './providers.js';

const initial={provider:'openrouter',name:'',base:'',key:'',model:''};

export default function ProviderConnections({connections,onSave,onRemove,onUse,authorizedKey,onAuthorizationUsed,disabled}){
 const [editing,setEditing]=useState(null),[form,setForm]=useState(initial);
 const [models,setModels]=useState([]),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [directory,setDirectory]=useState(null),[query,setQuery]=useState('');
 const providerId=useId();
 const existing=connections.find(item=>item.id===editing);
 useEffect(()=>{
  if(authorizedKey){setEditing(null);setForm({...initial,key:authorizedKey});setNotice('Signed in to OpenRouter. Save this connection to use it.');}
 },[authorizedKey]);
 function change(field,value){
  setForm(current=>({...current,[field]:value}));setError('');setNotice('');
  if(field!=='model'&&field!=='name')setModels([]);
 }
 function open(connection){
  setEditing(connection.id);setForm({provider:connection.provider,name:connection.name,base:connection.base,key:'',model:connection.model});
  setModels([]);setError('');setNotice('');onAuthorizationUsed();
 }
 function reset(){
  setEditing(null);setForm(initial);onAuthorizationUsed();setModels([]);setError('');setNotice('');
 }
 async function run(action,work){
  setBusy(action);setError('');setNotice('');
  try{await work();}catch(error){setError(error.message);}
  finally{setBusy('');}
 }
 function submit(event){
  event.preventDefault();
  run('save',async()=>{
   await onSave(connectionFrom(form,existing));reset();setNotice('Connection saved.');
  });
 }
 const namedProviders=directory?.filter(item=>(item.name+' '+item.id).toLowerCase().includes(query.trim().toLowerCase())).slice(0,24);
 return <section className="direct-settings" aria-label="Provider connections">
  <div className="panel-title"><div className="section-icon"><Plug size={18}/></div><div><h1>Providers</h1><p>Connect an account on this device.</p></div></div>
  <div className="connections-list">
   {connections.map(item=><article key={item.id} className="connection-row">
    <div><b>{item.name}</b><small>{item.model||'Choose a model'} · {item.key?'API key':'No key'}</small></div>
    <button type="button" className="button secondary" onClick={()=>open(item)} disabled={!!busy||disabled} aria-label={'Edit '+item.name}>Edit</button>
    <button type="button" className="button secondary" onClick={()=>onUse(item.id)} disabled={disabled} aria-label={'Chat with '+item.name}><ChevronRight size={17}/></button>
   </article>)}
  </div>
  <form className="connection-form" onSubmit={submit}>
   <div className="form-title"><h2>{existing?'Edit connection':'Add connection'}</h2>{existing&&<button className="button icon" type="button" onClick={reset} aria-label="Cancel editing"><X size={18}/></button>}</div>
   <div className="form-field"><label htmlFor={providerId}>Provider</label><select id={providerId} value={form.provider} disabled={!!existing||!!busy||disabled} onChange={event=>{setForm({...initial,provider:event.target.value});setModels([]);setNotice('');setError('');onAuthorizationUsed();}}>{presets.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
   {form.provider==='custom'&&<><label>Connection name<input value={form.name} maxLength={80} onChange={event=>change('name',event.target.value)}/></label><label>API base URL<input value={form.base} required type="url" maxLength={2048} placeholder="https://api.example.com/v1" onChange={event=>change('base',event.target.value)}/></label></>}
   {form.provider==='openrouter'&&!existing&&<button className="button secondary" type="button" disabled={!!busy||disabled} onClick={()=>run('login',startOpenRouterLogin)}><KeyRound size={16}/> Sign in with OpenRouter</button>}
   <label>API key<input type="password" autoComplete="off" spellCheck={false} value={form.key} placeholder={existing?.key?'Leave blank to keep the current key':form.provider==='custom'?'Optional for endpoints that allow it':''} maxLength={4096} onChange={event=>change('key',event.target.value)}/></label>
   <div className="model-field"><label>Model ID<input value={form.model} maxLength={180} placeholder="Choose or enter a model ID" list="direct-models" onChange={event=>change('model',event.target.value)}/></label>
    <button type="button" className="button secondary" disabled={!!busy||disabled} onClick={()=>run('models',async()=>{const found=await listModels(connectionFrom(form,existing));setModels(found);setNotice(found.length?'Models found. Choose a model ID.':'No models were listed. Enter a model ID manually.');})}>{busy==='models'?'Loading…':'Find models'}</button>
   </div>
   {models.length>0&&<select aria-label="Discovered models" value={models.includes(form.model)?form.model:''} onChange={event=>change('model',event.target.value)}><option value="">Choose a discovered model</option>{models.map(model=><option key={model} value={model}>{model}</option>)}</select>}
   <div className="button-row"><button type="submit" className="button primary" disabled={!!busy||disabled}><Check size={16}/> Save connection</button>
    {existing&&<button type="button" className="button secondary" disabled={!!busy||disabled} onClick={()=>{if(confirm(`Remove ${existing.name} from this device?`))run('remove',async()=>{await onRemove(existing.id);reset();});}}>Disconnect</button>}
   </div>
   {notice&&<p role="status" className="notice">{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
  </form>
  <div className="directory">
   {!directory?<button type="button" className="button secondary" disabled={!!busy} onClick={()=>run('catalog',async()=>setDirectory(await publicCatalog()))}><Search size={16}/> Browse provider catalog</button>:<>
    <label>Search provider catalog<input value={query} placeholder="Search providers" onChange={event=>setQuery(event.target.value)}/></label>
    <ul>{namedProviders.map(item=><li key={item.id}><button type="button" className="button secondary" disabled={disabled} onClick={()=>{reset();setForm({...initial,provider:presets.some(preset=>preset.id===item.id)?item.id:'custom',name:item.name});}}>{item.name}</button></li>)}</ul>
    <p>For providers without a preset, enter their OpenAI-compatible API URL.</p>
   </>}
  </div>
 </section>;
}
