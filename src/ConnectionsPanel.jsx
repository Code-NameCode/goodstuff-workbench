import React,{useEffect,useRef,useState} from 'react';
import {Plug,Search,ExternalLink,Settings,RefreshCw,ArrowLeft} from 'lucide-react';
import './connections-panel.css';

function external(url){
 try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}
}
const signInLabels={pending:'Finish sign-in in your browser',declined:'Sign-in declined',expired:'Sign-in expired',failed:'Sign-in failed'};
const loopback=hostname=>['127.0.0.1','localhost','[::1]'].includes(hostname);
const needsDesktop=connection=>!window.workbenchDesktop&&!loopback(window.location.hostname)&&!connection.redirectUri?.startsWith('https://');
function openOriginal(url){
 const link=external(url);
 if(link){if(window.workbenchDesktop)window.workbenchDesktop.openExternal(link);else window.open(link,'_blank','noopener,noreferrer');}
}
function Setup({connection,onSave,onCancel}){
 const [clientId,setClientId]=useState(connection.clientId||''),[secret,setSecret]=useState('');
 return <form className="connector-setup" onSubmit={e=>{e.preventDefault();onSave({clientId,clientSecret:secret});}}>
  <h2>Configure {connection.name}</h2>
  <p className="sub">Register an OAuth application with the provider and add this redirect URL.</p>
  {connection.id==='ytmusic'&&<p className="sub">Use a separate Google Cloud project with YouTube Data API v3 enabled.</p>}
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
 const current=connections.find(c=>c.id===selected&&c.connected);
 const request=useRef(0);
 function closeBrowse(){request.current++;select('');setItems([]);setCursor(null);setDetail(null);setError('');}
 useEffect(()=>{if(selected&&!current)closeBrowse();},[selected,current]);
 async function run(work){setBusy(true);setError('');try{await work();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function browse(id,term='',page='',append=false){
  const revision=++request.current;
  const result=await api('connections/browse','POST',{id,query:term,cursor:page});
  if(revision!==request.current)return;
  setItems(old=>append?[...old,...result.items]:result.items);setCursor(result.next);setDetail(null);
 }
 async function readItem(id,itemId,page=''){
  const revision=++request.current;
  const item=await api('connections/item','POST',{id,itemId,cursor:page});
  if(revision!==request.current)return;
  setDetail(old=>page&&old?.id===item.id?{...item,items:[...(old.items||[]),...(item.items||[])]}:item);
 }
 function open(id){select(id);setQuery('');setItems([]);setCursor(null);setDetail(null);void run(()=>browse(id));}
 async function connect(id,browserTab){
  let attemptId;
  try{
   const result=await api('connections/connect','POST',{id});attemptId=result.attemptId;
   const url=external(result.url);
   if(!url||!url.startsWith('https://'))throw Error('The provider returned an invalid sign-in link.');
   if(window.workbenchDesktop?.openOAuthBrowser)await window.workbenchDesktop.openOAuthBrowser(url);
   else if(browserTab&&!browserTab.closed)browserTab.location.replace(url);
   else window.location.assign(url);
   await refresh();
  }catch(error){
   browserTab?.close();
   if(attemptId)await api('connections/cancel','POST',{id,attemptId}).catch(()=>{});
   throw error;
  }
 }
 return <div className="page-pad connections-page">
  <div className="page-heading"><div><h1>Connections</h1><p className="sub">Connect accounts to search and read their content with your agent.</p></div></div>
  {error&&<p className="connector-error" role="alert">{error}</p>}
  {current?<section className="connector-browser">
   <button className="secondary" onClick={closeBrowse}><ArrowLeft size={15}/> All connections</button>
   <h2>{current.name}</h2>
   {current.id==='ytmusic'?<p className="sub">Playlists available through your connected YouTube account.</p>:<form className="connector-search" onSubmit={e=>{e.preventDefault();void run(()=>browse(current.id,query));}}>
    <input aria-label={'Search '+current.name} placeholder="Search" value={query} onChange={e=>setQuery(e.target.value)}/>
    <button className="secondary" disabled={busy}><Search size={15}/> Search</button>
   </form>}
   <div className="connector-items">{items.map((item,i)=><button disabled={busy} key={item.id+':'+i} onClick={()=>void run(()=>readItem(current.id,item.id))}>
    <b>{item.title}</b><small>{item.subtitle}</small>
   </button>)}</div>
   {!busy&&!items.length&&<p className="sub">{current.id==='ytmusic'?'No playlists available.':'No results.'}</p>}
   {cursor&&<button className="secondary" disabled={busy} onClick={()=>void run(()=>browse(current.id,query,cursor,true))}>Load more</button>}
   {detail&&<article className="connector-detail"><h2>{detail.title}</h2>
    {external(detail.url)&&<button className="secondary" onClick={()=>openOriginal(detail.url)}><ExternalLink size={15}/> {current.id==='ytmusic'?'Open in YouTube Music':'Open original'}</button>}
    {detail.text&&<pre>{detail.text}</pre>}
    {!!detail.items?.length&&<ul>{detail.items.map((item,index)=><li key={item.id+':'+index}>{item.title}{item.subtitle&&' · '+item.subtitle}</li>)}</ul>}
    {detail.items?.length===0&&<p className="sub">No items available.</p>}
    {detail.next&&<button className="secondary" disabled={busy} onClick={()=>void run(()=>readItem(current.id,detail.id,detail.next))}>Load more playlist items</button>}
   </article>}
  </section>:<div className="connector-cards">{connections.map(c=><section className="connector-card" key={c.id}>
   <div className="connector-card-head"><span className="connector-icon"><Plug size={19}/></span><div><h2>{c.name}</h2>
    <small>{c.connected?'Connected · Read access':signInLabels[c.signIn?.status]||(!c.secureStorage?'Secure storage unavailable':c.configured?'Ready to connect':'Setup required')}</small></div></div>
   {c.id!=='github'&&c.configured&&!c.connected&&needsDesktop(c)&&<p className="sub">Open Connections on the desktop host to sign in.</p>}
   <div className="connector-actions">
    {c.connected?<><button className="secondary" disabled={busy} onClick={()=>open(c.id)}><Search size={15}/> Browse</button>
     <button className="secondary" disabled={busy} onClick={()=>void run(async()=>{await api('connections/disconnect','POST',{id:c.id});await refresh();})}>Disconnect</button></>:
     c.signIn?.status==='pending'?<button className="secondary" disabled={busy} onClick={()=>void run(async()=>{await api('connections/cancel','POST',{id:c.id,attemptId:c.signIn.attemptId});await refresh();})}>Cancel sign-in</button>:
     <button className="primary" disabled={busy||!c.configured||c.id!=='github'&&needsDesktop(c)} onClick={()=>{
      if(c.id==='github'){setSetup(c.id);return;}
      const tab=window.workbenchDesktop?.openOAuthBrowser?null:window.open('about:blank','_blank');
      if(tab)tab.opener=null;
      void run(()=>connect(c.id,tab));
     }}>{c.id==='github'?'Connect':c.signIn?'Retry browser sign-in':'Sign in via browser'}</button>}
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
