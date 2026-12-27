import React,{useEffect,useId,useRef,useState} from 'react';
import {Check,ChevronRight,KeyRound,Plug,Search,X} from 'lucide-react';
import {connectionFrom,discoverDraftModels,presets,publicCatalog,startOpenRouterLogin} from './providers.js';
import {validModelId} from '../server/provider-models.mjs';

const initial={provider:'openrouter',name:'',base:'',key:'',model:'',models:[],api:'openai-completions',headers:''};

export default function ProviderConnections({connections,onSave,onRemove,onUse,authorizedKey,onAuthorizationUsed,disabled}){
 const [editing,setEditing]=useState(null),[form,setForm]=useState(initial);
 const [models,setModels]=useState([]),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [modelQuery,setModelQuery]=useState('');
 const [manualModel,setManualModel]=useState('');
 const [modelLimit,setModelLimit]=useState(150);
 const [directory,setDirectory]=useState(null),[query,setQuery]=useState('');
 const providerId=useId();
 const discoveryRequest=useRef(0);
 const existing=connections.find(item=>item.id===editing);
 async function discover(){
  const current=++discoveryRequest.current;
  try{
   const found=await discoverDraftModels(form,existing);
   if(current!==discoveryRequest.current)return;
   setModels(found);setNotice(found.length?'Models found. Choose a model ID.':'No chat models were listed.');
   if(found.length)setForm(old=>({...old,model:old.model||found[0],models:old.models?.length?old.models:old.provider==='opencode-go'?found:[found[0]]}));
  }catch(e){if(current===discoveryRequest.current)setError(e.message);}
 }
 useEffect(()=>{
  ++discoveryRequest.current;setModels([]);
  if(editing||(!form.key&&!['opencode-go'].includes(form.provider))||form.provider==='custom'&&!form.base)return;
  const timer=setTimeout(()=>{setError('');void discover();},600);
  return()=>{clearTimeout(timer);++discoveryRequest.current;};
 },[form.provider,form.base,form.api,form.key,form.headers,editing]);
 useEffect(()=>{
  if(authorizedKey){setEditing(null);setForm({...initial,key:authorizedKey});setNotice('Signed in to OpenRouter. Save this connection to use it.');}
 },[authorizedKey]);
 function change(field,value){
  setForm(current=>({...current,[field]:value}));setError('');setNotice('');
  if(field!=='model'&&field!=='name')setModels([]);
 }
 function open(connection){
  setEditing(connection.id);setForm({provider:connection.provider,name:connection.name,base:connection.base,key:'',model:connection.model,models:connection.models||[connection.model].filter(Boolean),
   api:connection.api||(connection.provider==='anthropic'?'anthropic-messages':'openai-completions'),headers:''});
  setModels([]);setModelQuery('');setError('');setNotice('');onAuthorizationUsed();
 }
 function reset(){
  setEditing(null);setForm(initial);onAuthorizationUsed();setModels([]);setModelQuery('');setError('');setNotice('');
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
 function toggleModel(id){
  setForm(old=>{const selected=old.models||[],next=selected.includes(id)?selected.filter(m=>m!==id):[...selected,id];
   return {...old,models:next,model:next.includes(old.model)?old.model:next[0]||''};});
 }
 function useAll(){
  setForm(old=>({...old,models:[...new Set([...(old.models||[]),...models])],model:old.model||models[0]||''}));
 }
 function addManual(){
  const id=manualModel.trim();
  if(!validModelId(id)){setError('Enter a valid model ID without whitespace.');return;}
  setForm(old=>({...old,models:[...new Set([...(old.models||[]),id])],model:old.model||id}));
  setManualModel('');setError('');
 }
 const namedProviders=directory?.filter(item=>(item.name+' '+item.id).toLowerCase().includes(query.trim().toLowerCase())).slice(0,24);
 return <section className="direct-settings" aria-label="Provider connections">
  <div className="panel-title"><div className="section-icon"><Plug size={18}/></div><div><h1>Providers</h1><p>Connect an account on this device.</p></div></div>
  <p className="sub">Enable encrypted connection storage to save providers across app restarts.</p>
  <div className="connections-list">
   {connections.map(item=><article key={item.id} className="connection-row">
    <div><b>{item.name}</b><small>{item.models?.length||1} model(s) · {item.key?'API key':'No key'}</small></div>
    <button type="button" className="button secondary" onClick={()=>onSave({...item,enabled:item.enabled===false})} disabled={!!busy||disabled}>{item.enabled===false?'Enable':'Disable'}</button>
    <button type="button" className="button secondary" onClick={()=>open(item)} disabled={!!busy||disabled} aria-label={'Edit '+item.name}>Edit</button>
    <button type="button" className="button secondary" onClick={()=>onUse(item.id)} disabled={disabled||item.enabled===false} aria-label={'Chat with '+item.name}><ChevronRight size={17}/></button>
    <button type="button" className="button secondary" onClick={()=>{if(confirm('Delete '+item.name+'?'))onRemove(item.id);}} disabled={disabled}>Delete</button>
   </article>)}
  </div>
  <form className="connection-form" onSubmit={submit}>
   <div className="form-title"><h2>{existing?'Edit connection':'Add connection'}</h2>{existing&&<button className="button icon" type="button" onClick={reset} aria-label="Cancel editing"><X size={18}/></button>}</div>
   <div className="form-field"><label htmlFor={providerId}>Provider</label><select id={providerId} value={form.provider} disabled={!!existing||!!busy||disabled} onChange={event=>{const provider=event.target.value;const suggested=provider==='zai-coding'?'glm-5.4':'';setForm({...initial,provider,model:suggested,models:suggested?[suggested]:[],api:provider==='anthropic'?'anthropic-messages':'openai-completions'});setModels([]);setNotice('');setError('');onAuthorizationUsed();}}>{presets.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
   {form.provider==='custom'&&<><label>Connection name<input value={form.name} maxLength={80} onChange={event=>change('name',event.target.value)}/></label><label>API base URL<input value={form.base} required type="url" maxLength={2048} placeholder="https://api.example.com/v1" onChange={event=>change('base',event.target.value)}/></label></>}
   <label>API protocol<select value={form.api} onChange={event=>change('api',event.target.value)}><option value="openai-completions">OpenAI compatible</option><option value="anthropic-messages">Anthropic compatible</option></select></label>
   <label>Custom headers (JSON)<textarea value={form.headers} placeholder={existing?.headers&&Object.keys(existing.headers).length?'Leave blank to keep stored headers':'{}'} onChange={event=>change('headers',event.target.value)}/></label>
   {form.provider==='openrouter'&&!existing&&(navigator.userAgent.includes('GoodstuffAndroid')?<p>Enter an OpenRouter API key to connect on Android.</p>:<button className="button secondary" type="button" disabled={!!busy||disabled} onClick={()=>run('login',startOpenRouterLogin)}><KeyRound size={16}/> Sign in with OpenRouter</button>)}
   <label>API key<input type="password" autoComplete="off" spellCheck={false} value={form.key} placeholder={existing?.key?'Leave blank to keep the current key':form.provider==='custom'?'Optional for endpoints that allow it':''} maxLength={4096} onChange={event=>change('key',event.target.value)}/></label>
   <div className="model-field"><label>Default model ID<input value={form.model} maxLength={256} placeholder="Choose or enter a model ID" onChange={event=>change('model',event.target.value)}/></label>
    <button type="button" className="button secondary" disabled={!!busy||disabled} onClick={()=>run('models',discover)}>{busy==='models'?'Loading…':'Refresh models'}</button>
   </div>
   <div className="model-field"><label>Additional model ID<input value={manualModel} maxLength={256} onChange={e=>setManualModel(e.target.value)}/></label>
    <button type="button" className="button secondary" disabled={!manualModel.trim()||disabled} onClick={addManual}>Add model ID</button>
   </div>
   {!!form.models?.filter(id=>!models.includes(id)).length&&<div className="model-multiselect">
    {form.models.filter(id=>!models.includes(id)).map(id=><div className="button-row" key={id}><span>{id}</span>
     <button type="button" className="button secondary" onClick={()=>toggleModel(id)}>Remove model</button></div>)}
   </div>}
   {models.length>0&&<div className="model-multiselect">
    <p>{form.models?.length||0} models selected</p>
    <div className="button-row"><button type="button" className="button secondary" onClick={useAll}>Use all models</button>
     <button type="button" className="button secondary" onClick={()=>setForm(old=>({...old,models:[],model:''}))}>Clear selection</button></div>
    <label>Search models<input value={modelQuery} onChange={e=>{setModelQuery(e.target.value);setModelLimit(150);}}/></label>
    <div className="model-checklist" aria-label="Available models">{models.filter(m=>m.toLowerCase().includes(modelQuery.toLowerCase())).slice(0,modelLimit).map(model=><label key={model}>
     <input type="checkbox" checked={(form.models||[]).includes(model)} onChange={()=>toggleModel(model)}/>{model}
    </label>)}</div>
    {models.filter(m=>m.toLowerCase().includes(modelQuery.toLowerCase())).length>modelLimit&&<button type="button" className="button secondary" onClick={()=>setModelLimit(n=>n+150)}>Show more models</button>}
   </div>}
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
