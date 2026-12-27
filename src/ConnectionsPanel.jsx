import React,{useState} from 'react';
import {Plug,Search,ExternalLink,Settings,RefreshCw,ArrowLeft} from 'lucide-react';
import './connections-panel.css';

function external(url){
 try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}
}
function Setup({connection,onSave,onCancel}){
 const [clientId,setClientId]=useState(connection.clientId||''),[secret,setSecret]=useState('');
 return <form className="connector-setup" onSubmit={e=>{e.preventDefault();onSave({clientId,clientSecret:secret});}}>
  <h2>Configure {connection.name}</h2>
  <p className="sub">Register an OAuth application with the provider and add this redirect URL.</p>
  <code className="connector-uri">{connection.redirectUri}</code>
  <p className="sub">Requested permission · {connection.scope}</p>
  <label>OAuth client ID<input required value={clientId} onChange={e=>setClientId(e.target.value)} autoComplete="off"/></label>
  <label>OAuth client secret {connection.id==='canva'?'':'(if required)'}<input type="password" value={secret} onChange={e=>setSecret(e.target.value)} placeholder={connection.hasSecret?'Stored secret · leave blank to keep':'Client secret'} autoComplete="new-password"/></label>
  <div className="connector-actions"><button className="primary" type="submit">Save configuration</button><button className="secondary" type="button" onClick={onCancel}>Cancel</button></div>
 </form>;
}
function GitHubSetup({onSave,onCancel}){
 const [token,setToken]=useState('');
 return <form className="connector-setup" onSubmit={e=>{e.preventDefault();onSave(token);}}>
  <h2>Connect GitHub</h2>
  <p className="sub">Use a fine-grained personal access token with repository contents, issues and pull requests read permissions.</p>
  <label>GitHub personal access token<input type="password" required autoComplete="new-password" value={token} onChange={e=>setToken(e.target.value)}/></label>
  <div className="connector-actions"><button className="primary" type="submit">Connect GitHub</button><button className="secondary" type="button" onClick={onCancel}>Cancel</button></div>
 </form>;
}
export default function ConnectionsPanel({connections=[],api,refresh}){
 const [setup,setSetup]=useState(''),[selected,select]=useState(''),[query,setQuery]=useState('');
 const [items,setItems]=useState([]),[cursor,setCursor]=useState(null),[detail,setDetail]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const current=connections.find(c=>c.id===selected);
 async function run(work){setBusy(true);setError('');try{await work();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function browse(id,term='',page='',append=false){
  const result=await api('connections/browse','POST',{id,query:term,cursor:page});
  setItems(old=>append?[...old,...result.items]:result.items);setCursor(result.next);setDetail(null);
 }
 function open(id){select(id);setQuery('');setItems([]);setCursor(null);setDetail(null);void run(()=>browse(id));}
 async function connect(id){
  const {url}=await api('connections/connect','POST',{id});
  if(window.workbenchDesktop)window.workbenchDesktop.openExternal(url);else window.location.assign(url);
 }
 return <div className="page-pad connections-page">
  <div className="page-heading"><div><h1>Connections</h1><p className="sub">Connect accounts to search and read their content with your agent.</p></div></div>
  {error&&<p className="connector-error" role="alert">{error}</p>}
  {current?<section className="connector-browser">
   <button className="secondary" onClick={()=>{select('');setError('');}}><ArrowLeft size={15}/> All connections</button>
   <h2>{current.name}</h2>
   <form className="connector-search" onSubmit={e=>{e.preventDefault();void run(()=>browse(current.id,query));}}>
    <input aria-label={'Search '+current.name} placeholder="Search" value={query} onChange={e=>setQuery(e.target.value)}/>
    <button className="secondary" disabled={busy}><Search size={15}/> Search</button>
   </form>
   <div className="connector-items">{items.map((item,i)=><button key={item.id+':'+i} onClick={()=>void run(async()=>setDetail(await api('connections/item','POST',{id:current.id,itemId:item.id})))}>
    <b>{item.title}</b><small>{item.subtitle}</small>
   </button>)}</div>
   {!busy&&!items.length&&<p className="sub">No results.</p>}
   {cursor&&<button className="secondary" disabled={busy} onClick={()=>void run(()=>browse(current.id,query,cursor,true))}>Load more</button>}
   {detail&&<article className="connector-detail"><h2>{detail.title}</h2>
    {external(detail.url)&&<button className="secondary" onClick={()=>window.workbenchDesktop?window.workbenchDesktop.openExternal(external(detail.url)):window.open(external(detail.url),'_blank','noopener,noreferrer')}><ExternalLink size={15}/> Open original</button>}
    <pre>{detail.text}</pre></article>}
  </section>:<div className="connector-cards">{connections.map(c=><section className="connector-card" key={c.id}>
   <div className="connector-card-head"><span className="connector-icon"><Plug size={19}/></span><div><h2>{c.name}</h2>
    <small>{c.connected?'Connected · Read access':c.configured?'Ready to connect':c.secureStorage?'Setup required':'Secure storage unavailable'}</small></div></div>
   <div className="connector-actions">
    {c.connected?<><button className="secondary" disabled={busy} onClick={()=>open(c.id)}><Search size={15}/> Browse</button>
     <button className="secondary" disabled={busy} onClick={()=>void run(async()=>{await api('connections/disconnect','POST',{id:c.id});await refresh();})}>Disconnect</button></>:
     <button className="primary" disabled={busy||!c.configured} onClick={()=>c.id==='github'?setSetup(c.id):void run(()=>connect(c.id))}>Connect</button>}
    {c.id!=='github'&&<button className="secondary" disabled={!c.secureStorage||busy} onClick={()=>setSetup(setup===c.id?'':c.id)}><Settings size={15}/> Configure</button>}
   </div>
   {setup===c.id&&c.id==='github'&&<GitHubSetup onCancel={()=>setSetup('')} onSave={token=>void run(async()=>{
    await api('connections/token','POST',{id:'github',token});setSetup('');await refresh();
   })}/>}
   {setup===c.id&&c.id!=='github'&&<Setup key={c.id} connection={c} onCancel={()=>setSetup('')} onSave={values=>void run(async()=>{
    await api('connections/configure','POST',{id:c.id,...values});setSetup('');await refresh();
   })}/>}
  </section>)}</div>}
  {busy&&<p role="status" className="sub"><RefreshCw size={14}/> Loading…</p>}
 </div>;
}
