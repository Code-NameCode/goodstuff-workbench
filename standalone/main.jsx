import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowLeft,ArrowUp,ChevronDown,Download,Lock,MessageSquare,Plus,Settings2,Square} from 'lucide-react';
import {marked} from 'marked';
import DOMPurify from 'dompurify';
import ProviderConnections from './ProviderConnections.jsx';
import {completeChat,finishOpenRouterLogin} from './providers.js';
import {createVault,removeVault,saveVault,unlockVault,vaultExists} from './vault.js';
import {finishStartup} from '../src/startup.js';
import './style.css';

const chatKey='wb-standalone-chats';
const suggestions=[
 ['Plan a task','Help me turn this task into an implementation plan: '],
 ['Explain code','Explain this code and identify any fragile assumptions: '],
 ['Review changes','Review these changes and list actionable findings: '],
 ['Draft documentation','Help me draft documentation for: '],
];

function readChats(){
 try{const saved=JSON.parse(localStorage.getItem(chatKey)||'[]');return Array.isArray(saved)?saved:[];}
 catch{return [];}
}

function Reply({content}){
 const html=DOMPurify.sanitize(marked.parse(content),{ALLOWED_TAGS:['p','strong','em','del','h1','h2','h3','h4','ul','ol','li','pre','code','blockquote','hr','br','table','thead','tbody','tr','th','td'],ALLOWED_ATTR:[]});
 return <div className="reply" dangerouslySetInnerHTML={{__html:html}}/>;
}

function ConnectionVault({hasVault,locked,onUnlock,onCreate,onLock,onReset,busy}){
 const [password,setPassword]=useState('');
 async function submit(event){
  event.preventDefault();
  if(await (locked?onUnlock(password):onCreate(password)))setPassword('');
 }
 return <section className="vault" aria-label="Connection storage">
  <div className="form-title"><h2><Lock size={15}/> Connection storage</h2>{hasVault&&!locked&&<button type="button" className="button secondary" onClick={onLock} disabled={busy}>Lock</button>}</div>
  {hasVault&&!locked?<p>Connections are encrypted on this device.</p>:<>
   <p>{locked?'Unlock the connections saved on this device.':'Keys are cleared when this page reloads unless you enable encrypted storage.'}</p>
   <form onSubmit={submit}>
    <label>Passphrase<input type="password" required minLength={locked?1:12} maxLength={256} value={password} autoComplete={locked?'current-password':'new-password'} onChange={event=>setPassword(event.target.value)}/></label>
    <button type="submit" className="button secondary" disabled={busy}>{locked?'Unlock connections':'Enable encrypted storage'}</button>
   </form>
   {locked&&<button className="text-action" type="button" disabled={busy} onClick={onReset}>Reset saved connections</button>}
  </>}
 </section>;
}

function App(){
 useEffect(finishStartup,[]);
 const [connections,setConnections]=useState([]),[selectedId,select]=useState('');
 const [hasVault,setHasVault]=useState(vaultExists),[vault,setVault]=useState(null),[vaultBusy,setVaultBusy]=useState(false);
 const [view,setView]=useState('chat'),[error,setError]=useState(''),[authorizedKey,setAuthorizedKey]=useState(null);
 const [chats,setChats]=useState(readChats),[active,activate]=useState(()=>readChats()[0]?.id||''),[draft,setDraft]=useState('');
 const [showChats,setShowChats]=useState(false);
 const [pending,setPending]=useState(null),[installEvent,setInstallEvent]=useState(null);
 const controller=useRef(null),messages=useRef(null),composer=useRef(null);
 const resumeScroll=useRef(null);
 const selected=connections.find(item=>item.id===selectedId)||connections[0];
 const chat=chats.find(item=>item.id===active);
 const locked=hasVault&&!vault;

 useEffect(()=>{
  const install=event=>{event.preventDefault();setInstallEvent(event);};
  const installed=()=>setInstallEvent(null);
  window.addEventListener('beforeinstallprompt',install);window.addEventListener('appinstalled',installed);
  if(new URL(location.href).searchParams.has('code')){
   setView('providers');
   finishOpenRouterLogin().then(setAuthorizedKey).catch(failure=>setError(failure.message));
  }
  return()=>{window.removeEventListener('beforeinstallprompt',install);window.removeEventListener('appinstalled',installed);};
 },[]);
 useEffect(()=>{
  if(!messages.current)return;
  messages.current.scrollTop=resumeScroll.current??messages.current.scrollHeight;
  resumeScroll.current=null;
 },[chat,pending,view]);

 async function storeConnections(next){
  if(locked)throw Error('Unlock saved connections first.');
  if(next.length>20)throw Error('This device can hold up to 20 connections.');
  if(vault)await saveVault(vault,next);
  setConnections(next);
 }
 async function saveConnection(connection){
  const next=connections.some(item=>item.id===connection.id)?connections.map(item=>item.id===connection.id?connection:item):[...connections,connection];
  await storeConnections(next);select(connection.id);
 }
 async function withVault(work){
  setVaultBusy(true);setError('');
  try{await work();return true;}
  catch(error){setError(error.message);return false;}
  finally{setVaultBusy(false);}
 }
 function newChat(){activate('');setDraft('');setError('');setShowChats(false);}
 function openChat(id){if(id!==active){activate(id);setDraft('');setError('');}setShowChats(false);}
 function openProviders(){resumeScroll.current=messages.current?.scrollTop??null;setError('');setShowChats(false);setView('providers');}
 function backToChat(){setView('chat');setError('');}
 function useConnection(id){select(id);backToChat();}
 async function send(event){
  event.preventDefault();
  const content=draft.trim();
  if(!content||!selected?.model||controller.current)return;
  const request=new AbortController();
  controller.current=request;
  setError('');setPending(content);setDraft('');
  const history=[...(chat?.messages||[]),{role:'user',content}];
  try{
   const signal=AbortSignal.any([request.signal,AbortSignal.timeout(90000)]);
   const reply=await completeChat(selected,history.slice(-31),signal);
   const entry={id:chat?.id||crypto.randomUUID(),title:chat?.title||content.split('\n')[0].slice(0,50),messages:[...history,{role:'assistant',content:reply}].slice(-50)};
   const next=[entry,...chats.filter(item=>item.id!==entry.id)].slice(0,20);
   setChats(next);activate(entry.id);
   try{localStorage.setItem(chatKey,JSON.stringify(next));}catch{setError('Device storage is full. This reply is available in the current tab.');}
  }catch(error){
   if(!request.signal.aborted)setError(error.name==='TimeoutError'?'The provider request timed out. Try again.':error.message);
   setDraft(content);
  }finally{controller.current=null;setPending(null);}
 }

 return <div className="shell">
  <header className="topbar"><div className="brand"><img src="./icon.svg" width="31" height="31" alt=""/><div><b>Goodstuff-Work</b><small>Standalone</small></div></div>
   <nav aria-label="Workbench">{view==='providers'?<button type="button" className="button secondary" onClick={backToChat}><ArrowLeft size={17} aria-hidden="true"/> Back to chat</button>:<>
    <button type="button" className="button" aria-current="page" onClick={backToChat}><MessageSquare size={17}/> Chat</button><button type="button" className="button" disabled={!!pending} onClick={openProviders}><Settings2 size={17}/> Providers</button>
   </>}</nav>
   {installEvent&&<button type="button" className="button secondary install" onClick={async()=>{await installEvent.prompt();setInstallEvent(null);}}><Download size={16}/> Install</button>}
  </header>
  {view==='providers'?<main className="settings-page">
   {error&&<p role="alert" className="error">{error}</p>}
   <ConnectionVault hasVault={hasVault} locked={locked} busy={vaultBusy}
    onCreate={passphrase=>withVault(async()=>{const next=await createVault(passphrase);await saveVault(next,connections);setVault(next);setHasVault(true);})}
    onUnlock={passphrase=>withVault(async()=>{const next=await unlockVault(passphrase);setVault(next.vault);setConnections(next.connections);})}
    onLock={()=>{setVault(null);setConnections([]);select('');setAuthorizedKey(null);}}
    onReset={()=>{if(confirm('Delete all saved provider connections on this device?')){removeVault();setHasVault(false);setError('');}}}/>
   {!locked&&<ProviderConnections connections={connections} onSave={saveConnection} onRemove={id=>storeConnections(connections.filter(item=>item.id!==id))} onUse={useConnection} authorizedKey={authorizedKey} onAuthorizationUsed={()=>setAuthorizedKey(null)} disabled={vaultBusy}/>}
  </main>:<main className="workspace">
   <aside className="history"><button type="button" className="button secondary" onClick={newChat} disabled={!!pending}><Plus size={16}/> New chat</button>
    {chats.length>0&&<><button type="button" className="button secondary history-toggle" aria-expanded={showChats} aria-controls="standalone-recent-chats" onClick={()=>setShowChats(value=>!value)}><ChevronDown size={16} aria-hidden="true"/> Recent chats</button>
     <nav id="standalone-recent-chats" aria-label="Recent chats" data-expanded={showChats}>{chats.map(item=><button type="button" className="button" key={item.id} title={item.title} aria-current={item.id===active?'page':undefined} onClick={()=>openChat(item.id)} disabled={!!pending}>{item.title}</button>)}</nav>
    </>}
   </aside>
   <section className="chat" aria-label="Chat">
    <div className="messages" ref={messages}>
     {chat?.messages.map((message,index)=><article key={index} className={message.role}><span>{message.role==='user'?'You':'Assistant'}</span>{message.role==='assistant'?<Reply content={message.content}/>:<p>{message.content}</p>}</article>)}
     {pending&&<><article className="user"><span>You</span><p>{pending}</p></article><p className="muted" role="status">Waiting for the provider…</p></>}
     {!chat&&!pending&&<div className="welcome"><img src="./icon.svg" width="74" height="74" alt=""/><h1>What are we working on?</h1>
      {locked?<button type="button" className="button primary" onClick={openProviders}><Lock size={16}/> Unlock connections</button>:!selected?<button type="button" className="button primary" onClick={openProviders}>Connect a provider</button>:null}
     </div>}
    </div>
    <div className="compose-area">
     {!chat&&selected&&!pending&&<div className="suggestions" aria-label="Quick suggestions">{suggestions.map(([label,prompt])=><button type="button" className="button secondary" key={label} onClick={()=>{setDraft(current=>current?current+'\n\n'+prompt:prompt);composer.current?.focus();}}>{label}</button>)}</div>}
     {error&&<p role="alert" className="error">{error}</p>}
     <form className="composer" onSubmit={send}>
      <textarea ref={composer} rows={3} maxLength={32000} aria-label="Message" placeholder="Ask a question or describe a task…" value={draft} onChange={event=>setDraft(event.target.value)} disabled={!!pending}
       onKeyDown={event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.nativeEvent.isComposing){event.preventDefault();event.currentTarget.form.requestSubmit();}}}/>
      <div className="composer-bar">
       {selected?<select aria-label="Active provider" disabled={!!pending} value={selected.id} onChange={event=>select(event.target.value)}>{connections.map(item=><option key={item.id} value={item.id}>{item.name}{item.model?' · '+item.model:''}</option>)}</select>:<button className="button secondary" type="button" onClick={openProviders}>{locked&&chat?'Unlock connections':'Providers'}</button>}
       {selected&&!selected.model&&<button type="button" className="button secondary" onClick={openProviders}>Choose a model</button>}
       {pending?<button type="button" className="button primary icon" aria-label="Stop request" onClick={()=>controller.current?.abort()}><Square size={17}/></button>:<button type="submit" className="button primary icon" aria-label="Send message" disabled={!selected?.model||!draft.trim()}><ArrowUp size={19}/></button>}
      </div>
     </form>
     <a className="credit" href="https://goodstuffdesigns.co.za/" target="_blank" rel="noopener noreferrer">Powered By Goodstuff Designs</a>
    </div>
   </section>
  </main>}
 </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
if(import.meta.env.PROD&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
