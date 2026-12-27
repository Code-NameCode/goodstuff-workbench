import React,{useEffect,useRef,useState} from 'react';
import {openCodeGoBase} from '../server/provider-models.mjs';

const empty={id:'',name:'',api:'openai-completions',baseUrl:'',models:[],enabled:true};
export function ProviderSettings({api,onChange}){
 const [catalog,setCatalog]=useState(null),[form,setForm]=useState(null),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const [key,setKey]=useState(''),[headers,setHeaders]=useState(''),[clear,setClear]=useState(false),[ids,setIds]=useState('');
 const [available,setAvailable]=useState([]),[discovery,setDiscovery]=useState('');
 const [optionModel,setOptionModel]=useState(''),[notice,setNotice]=useState('');
 const request=useRef(0);
 const autoIds=useRef('');
 const base=form?.baseUrl,protocol=form?.api,existingId=form?.hasKey!==undefined?form.id:undefined;
 const presetId=form?.id;
 async function discover(){
  if(!base)return;
  const current=++request.current;setDiscovery('Loading models…');
  try{
   const result=await api('providers/discover','POST',{baseUrl:base,api:protocol,existingId,apiKey:key,clearCredentials:clear,
    ...(headers.trim()?{headers:JSON.parse(headers)}:{})});
   if(current!==request.current)return;
   setAvailable(result.models);setDiscovery(result.models.length?result.models.length+' models found.':'No chat models were listed.');
   if(base===openCodeGoBase&&!existingId){
    const next=result.models.map(m=>m.id).join('\n'),previous=autoIds.current;
    setIds(old=>!old||old===previous?next:old);autoIds.current=next;
   }
  }catch(e){if(current===request.current){setAvailable([]);setDiscovery(e.message);}}
 }
 useEffect(()=>{
  ++request.current;setAvailable([]);setDiscovery('');
  if(!base||existingId||(!key&&base!==openCodeGoBase&&presetId!=='ollama'))return;
  const timer=setTimeout(()=>void discover(),600);
  return()=>{clearTimeout(timer);++request.current;};
 },[base,protocol,key,headers,clear,existingId,presetId,api]);
 async function load(){const data=await api('providers');setCatalog(data);}
 useEffect(()=>{load().catch(e=>setError(e.message));},[api]);
 function edit(p){
  setForm(p?{...p}:{...empty});setIds((p?.models||[]).map(m=>m.id).join('\n'));
  setKey('');setHeaders('');setClear(false);setError('');setNotice('');setOptionModel('');setAvailable([]);setDiscovery('');autoIds.current='';
 }
 function preset(id){
  const p=catalog.presets.find(x=>x.id===id);if(!p)return;
  let newId=p.id==='custom'?'':p.id;
  if(newId){let n=2;while(catalog.providers.some(item=>item.id===newId))newId=p.id+'-'+n++;}
  setForm(old=>({...old,id:old.hasKey!==undefined?old.id:newId,name:p.id==='custom'?'':p.name,api:p.api,baseUrl:p.baseUrl}));
  const suggested=p.id==='zai-coding'?'glm-5.4':'';
  setIds(suggested);autoIds.current=suggested;setForm(old=>({...old,models:[]}));
 }
 const field=(name,value)=>setForm(old=>({...old,[name]:value}));
 async function save(event){
  event.preventDefault();setSaving(true);setError('');
  try{
   const metadata=new Map([...available,...form.models].map(m=>[m.id,m]));
   const models=[...new Set(ids.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))].map(id=>metadata.get(id)||{id});
   const body={...form,models,...(key?{apiKey:key}:{}),...(headers.trim()?{headers:JSON.parse(headers)}:{}),clearCredentials:clear};
   await api('providers',form.hasKey===undefined?'POST':'PATCH',body);
   setForm(null);setKey('');setHeaders('');setNotice('Provider saved with '+models.length+' models.');onChange?.();await load();
  }catch(e){setError(e.message);}finally{setSaving(false);}
 }
 async function toggle(p){
  try{setError('');await api('providers','PATCH',{...p,enabled:!p.enabled});await load();onChange?.();}
  catch(e){setError(e.message);}
 }
 async function remove(p){
  if(!confirm('Delete provider '+p.name+' and its stored credentials?'))return;
  try{await api('providers','DELETE',{id:p.id});await load();onChange?.();}catch(e){setError(e.message);}
 }
 return <section className="provider-settings">
  <h2>Providers</h2>
  <p className="sub">Configure the providers and models available to Pi. Changes apply to the next turn.</p>
  {error&&<p role="alert">{error}</p>}
  {notice&&!form&&<p role="status">{notice}</p>}
  {catalog&&!catalog.secureStorage&&<p role="alert">Secure storage is unavailable. Use the desktop app or configure the server vault key.</p>}
  {!form?<><button className="secondary" onClick={()=>edit(null)}>Add provider</button>
   {catalog?.providers.map(p=><div className="provider-record" key={p.id}>
    <div><b>{p.name}</b><small>{p.id} · {p.models.length} models · {p.enabled?'Enabled':'Disabled'}</small></div>
    <button onClick={()=>void toggle(p)}>{p.enabled?'Disable':'Enable'}</button>
    <button onClick={()=>edit(p)}>Edit</button><button onClick={()=>void remove(p)}>Delete</button>
   </div>)}
  </>:<form className="provider-form" onSubmit={save}>
   {form.hasKey===undefined&&<label>Preset<select defaultValue="" onChange={e=>preset(e.target.value)}><option value="">Choose a preset</option>{catalog?.presets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   <label>Provider ID<input required value={form.id} readOnly={form.hasKey!==undefined} onChange={e=>field('id',e.target.value)}/></label>
   <label>Display name<input required value={form.name} onChange={e=>field('name',e.target.value)}/></label>
   <label>API protocol<select value={form.api} onChange={e=>field('api',e.target.value)}>{catalog?.apis.map(a=><option key={a}>{a}</option>)}</select></label>
   <label>Base URL<input required type="url" value={form.baseUrl} onChange={e=>field('baseUrl',e.target.value)} placeholder="https://api.example.com/v1"/></label>
   <label>API key<input type="password" autoComplete="new-password" value={key} onChange={e=>setKey(e.target.value)} placeholder={form.hasKey?'Stored key — leave blank to keep':'Optional for local servers'}/></label>
   <label>Custom headers (JSON)<textarea value={headers} onChange={e=>setHeaders(e.target.value)} placeholder={'{"X-Example":"value"}'}/></label>
   {!!form.headerNames?.length&&<small>Stored headers: {form.headerNames.join(', ')}. Enter a JSON object to replace them.</small>}
   {form.hasKey!==undefined&&<label><input type="checkbox" checked={clear} onChange={e=>setClear(e.target.checked)}/> Clear stored credentials and headers</label>}
   <div className="provider-discovery">
    <button type="button" className="secondary" onClick={()=>void discover()}>Refresh available models</button>
    {discovery&&<small role="status">{discovery}</small>}
    {!!available.length&&<><label>Add an available model<select value="" onChange={e=>{const id=e.target.value;if(id)setIds(old=>[...new Set([...old.split(/\r?\n/).filter(Boolean),id])].join('\n'));}}>
     <option value="">Choose a model</option>{available.map(m=><option key={m.id} value={m.id}>{m.name} · {m.id}</option>)}
    </select></label><button type="button" onClick={()=>setIds(old=>[...new Set([...old.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),...available.map(m=>m.id)])].join('\n'))}>Use all listed models</button></>}
   </div>
   <label>Model IDs, one per line<textarea required value={ids} onChange={e=>setIds(e.target.value)} placeholder="model-id"/></label>
   {ids.trim()&&<label>Model options<select value={optionModel} onChange={e=>setOptionModel(e.target.value)}>
    <option value="">Choose a model to configure</option>{[...new Set(ids.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))].map(id=><option key={id} value={id}>{id}</option>)}
   </select></label>}
   {[...new Set(ids.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))].filter(id=>id===optionModel).map(id=>{
    const m=form.models.find(item=>item.id===id)||available.find(item=>item.id===id)||{id,contextWindow:128000,maxTokens:8192,reasoning:false};
    const update=patch=>field('models',[...form.models.filter(item=>item.id!==id),{...m,...patch}]);
    return <details key={id}><summary>Model options · {id}</summary>
     <label>Context window<input type="number" min="1" value={m.contextWindow} onChange={e=>update({contextWindow:Number(e.target.value)})}/></label>
     <label>Maximum output tokens<input type="number" min="1" value={m.maxTokens} onChange={e=>update({maxTokens:Number(e.target.value)})}/></label>
     <label><input type="checkbox" checked={m.reasoning} onChange={e=>update({reasoning:e.target.checked})}/> Supports reasoning</label>
    </details>;
   })}
   <div><button className="secondary" disabled={saving}>{saving?'Saving…':'Save provider'}</button> <button type="button" onClick={()=>setForm(null)}>Cancel</button></div>
  </form>}
 </section>;
}
