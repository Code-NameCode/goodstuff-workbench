import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useMobileSurface} from '../src/mobileViewport.js';
import {attachmentTypes} from '../src/uploads.js';
import {createRoot} from 'react-dom/client';
import {ArrowLeft,ArrowUp,BookOpen,ChevronDown,ChevronRight,Download,FileText,FolderOpen,Lock,Menu,MessageSquare,Palette,PanelLeft,PanelRight,Pin,PinOff,Plus,Settings2,Square,Upload,X} from 'lucide-react';
import {marked} from 'marked';
import DOMPurify from 'dompurify';
import ProviderConnections from './ProviderConnections.jsx';
import GitHubConnection from './GitHubConnection.jsx';
import PairScanner from './PairScanner.jsx';
import {finishOpenRouterLogin} from './providers.js';
import ModelPicker from './ModelPicker.jsx';
import UserMessage from './UserMessage.jsx';
import {runPiChat} from './pi-agent.js';
import {browserLinkContext} from './link-context.js';
import {createVault,removeVault,saveVault,unlockVault,vaultExists} from './vault.js';
import {finishStartup} from '../src/startup.js';
import AgentActivity,{AgentSpinner,groupActivityParts} from '../src/AgentActivity.jsx';
import MessageClamp from '../src/MessageClamp.jsx';
import ChatHistory from '../src/ChatHistory.jsx';
import StreamingText from '../src/StreamingText.jsx';
import MessageTime from '../src/MessageTime.jsx';
import ThemeSettings from '../src/ThemeSettings.jsx';
import {useThemes} from '../src/useThemes.js';
import SkillsSettings from '../src/SkillsSettings.jsx';
import {createLocalSkills,skillCreateRequest,skillChatPrompt,saveGeneratedSkill,skillReferences} from './skills.js';
import './style.css';
import './skills.css';
import LocalFilesPanel from './LocalFilesPanel.jsx';
import {isFileDrag,readUploads} from '../src/uploads.js';
import {Bot} from 'lucide-react';
import CustomAgentsWorkspace from '../src/CustomAgentsWorkspace.jsx';
import {localCustomAgents} from './custom-agents.js';
import {MobileAttachMenu,MobileShortcuts} from '../src/MobileComposerControls.jsx';
import LocalLibrary,{readLocalLibrary} from './LocalLibrary.jsx';
import ProfileBackupSettings from '../src/ProfileBackupSettings.jsx';

const chatKey='wb-standalone-chats';
const projectKey='wb-standalone-projects';
const fileKey='wb-standalone-files';
const standaloneAttachmentTypes=attachmentTypes.split(',').filter(ext=>!['.mp3','.wav','.mp4','.webm'].includes(ext)).join(',');
const skillLibrary=createLocalSkills();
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
function readList(key){try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value:[];}catch{return [];}}

function Reply({content}){
 const html=DOMPurify.sanitize(marked.parse(content),{ALLOWED_TAGS:['p','strong','em','del','h1','h2','h3','h4','ul','ol','li','pre','code','blockquote','hr','br','table','thead','tbody','tr','th','td'],ALLOWED_ATTR:[]});
 return <div className="reply" dangerouslySetInnerHTML={{__html:html}}/>;
}

function AssistantReply({message,streaming=false}){
 return message.parts?.length?groupActivityParts(message.parts,message.events).map((part,index,groups)=>
   part.type==='text'?<StreamingText key={part.id} text={part.text} streaming={streaming&&index===groups.length-1}>{text=><Reply content={text}/>}</StreamingText>:<AgentActivity key={part.id} events={part.events}
   streaming={streaming} followedByText={groups.slice(index+1).some(p=>p.type==='text'&&p.text?.trim())}/>)
  :<><AgentActivity events={message.events} streaming={streaming}/>{message.content&&<StreamingText text={message.content} streaming={streaming}>{text=><Reply content={text}/>}</StreamingText>}</>;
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
 useMobileSurface();
 useEffect(finishStartup,[]);
 const themeSettings=useThemes();
 const [connections,setConnections]=useState([]),[selectedId,select]=useState('');
 const [hasVault,setHasVault]=useState(vaultExists),[vault,setVault]=useState(null),[vaultBusy,setVaultBusy]=useState(false);
 const [view,setView]=useState('chat'),[error,setError]=useState(''),[authorizedKey,setAuthorizedKey]=useState(null);
 const [chats,setChats]=useState(readChats),[active,activate]=useState(()=>readChats()[0]?.id||''),[draft,setDraft]=useState('');
 const [attachments,setAttachments]=useState([]),[readingAttachments,setReadingAttachments]=useState(false),attachmentInput=useRef(null),attachmentScope=useRef(0);
 const [projects,setProjects]=useState(()=>readList(projectKey));
 const [projectId,setProjectId]=useState(()=>localStorage.getItem('wb-standalone-active-project')||'');
 const [projectName,setProjectName]=useState('');
 const [creatingProject,setCreatingProject]=useState(false);
 const [showChats,setShowChats]=useState(false);
 const [sidebarSections,setSidebarSections]=useState({pinned:false,projects:false});
 const [expandedProjects,setExpandedProjects]=useState({});
 const [menuOpen,setMenuOpen]=useState(false);
 const [desktopAddress,setDesktopAddress]=useState('');
 const [drawer,setDrawer]=useState('');
 const [panelTab,setPanelTab]=useState('files');
 const [files,setFiles]=useState(()=>readList(fileKey));
 const [pending,setPending]=useState(null),[installEvent,setInstallEvent]=useState(null);
 const [partial,setPartial]=useState(null);
 const [launchRequest,setLaunchRequest]=useState(null);
 const controller=useRef(null),messages=useRef(null),composer=useRef(null);
 const pendingAt=useRef(null);
 const scrollPositions=useRef(new Map());
 const providers=connections.filter(item=>item.kind!=='service');
 const github=connections.find(item=>item.id==='service-github');
 const selected=providers.find(item=>item.id===selectedId&&item.enabled!==false)||providers.find(item=>item.enabled!==false);
 const chat=chats.find(item=>item.id===active&&String(item.projectId||'')===projectId);
 const visibleChats=chats.filter(item=>String(item.projectId||'')===projectId);
 const project=projects.find(item=>item.id===projectId);
 const locked=hasVault&&!vault;
 const customAgents=localCustomAgents(providers,selected);
 useLayoutEffect(()=>{
  const el=composer.current;if(!el)return;
  const resize=()=>{if(!window.matchMedia('(max-width:760px), (hover:none) and (pointer:coarse)').matches){el.style.height='';return;}
   el.style.height='auto';el.style.height=Math.min(el.scrollHeight,180)+'px';};
  resize();window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);
 },[draft,view]);
 useEffect(()=>{if(launchRequest){setLaunchRequest(null);void send({preventDefault(){}},launchRequest);}},[launchRequest]);
 useEffect(()=>{window.goodstuffDesktopError=message=>setError(message);return()=>{delete window.goodstuffDesktopError;};},[]);

 useEffect(()=>{
  if(!navigator.userAgent.includes('GoodstuffAndroid'))return;
  window.goodstuffBack=()=>{
   if(!window.dispatchEvent(new Event('goodstuff-modal-back',{cancelable:true})))return true;
   if(menuOpen){setMenuOpen(false);return true;}
   if(drawer){setDrawer('');return true;}
   if(view!=='chat'){setView('chat');setError('');return true;}
   if(showChats){setShowChats(false);return true;}
   return false;
  };
  return()=>{delete window.goodstuffBack;};
 },[view,showChats,menuOpen,drawer]);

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

 async function storeConnections(next){
  if(locked)throw Error('Unlock saved connections first.');
  if(next.length>20)throw Error('This device can hold up to 20 connections.');
  if(vault)await saveVault(vault,next);
  setConnections(next);
 }
 async function saveConnection(connection){
  if(!vault)throw Error('Enable or unlock encrypted connection storage to save providers on this device.');
  const next=connections.some(item=>item.id===connection.id)?connections.map(item=>item.id===connection.id?connection:item):[...connections,connection];
  await storeConnections(next);select(connection.id);
 }
 async function withVault(work){
  setVaultBusy(true);setError('');
  try{await work();return true;}
  catch(error){setError(error.message);return false;}
  finally{setVaultBusy(false);}
 }
 function clearAttachments(){attachmentScope.current++;setAttachments([]);setReadingAttachments(false);}
 function newChat(){activate('');setDraft('');clearAttachments();setError('');setShowChats(false);setDrawer('');}
 function openChat(id){if(id!==active){activate(id);setDraft('');clearAttachments();setError('');}setShowChats(false);setDrawer('');}
 function openProjectChat(item){
  const pid=String(item.projectId||'');setProjectId(pid);localStorage.setItem('wb-standalone-active-project',pid);
  activate(item.id);setDraft('');setError('');setShowChats(false);setDrawer('');
 }
 function sidebarProject(item,group){
  const key=group+':'+item.id,expanded=!!expandedProjects[key];
  const sessions=chats.filter(c=>c.projectId===item.id).sort((a,b)=>String(b.updated||b.messages?.at(-1)?.at||'').localeCompare(String(a.updated||a.messages?.at(-1)?.at||'')));
  return <div key={item.id}>
   <div className="standalone-project-row">
    <button type="button" className="button icon" aria-label={(expanded?'Collapse ':'Expand ')+item.name} aria-expanded={expanded} onClick={()=>setExpandedProjects(old=>({...old,[key]:!old[key]}))}>{expanded?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</button>
    <button type="button" className="button project-choice" aria-current={projectId===item.id?'page':undefined} onClick={()=>chooseProject(item.id)} disabled={!!pending}><FolderOpen size={16}/>{item.name}</button>
    <button type="button" className="button icon" aria-label={(item.pinned?'Unpin ':'Pin ')+item.name} aria-pressed={!!item.pinned} onClick={()=>pinProject(item.id)}>{item.pinned?<PinOff size={15}/>:<Pin size={15}/>}</button>
   </div>
   {expanded&&<nav className="standalone-project-chats" aria-label={item.name+' chats'}>{sessions.map(chat=><button type="button" className="button" key={chat.id} onClick={()=>openProjectChat(chat)} disabled={!!pending}>{item.pinned?<Pin size={13}/>:<MessageSquare size={13}/>} {chat.title}</button>)}{!sessions.length&&<small>No chats yet</small>}</nav>}
  </div>;
 }
 function chooseProject(id){setProjectId(id);localStorage.setItem('wb-standalone-active-project',id);activate('');setDraft('');clearAttachments();setDrawer('');}
 function createProject(event){
  event.preventDefault();const name=projectName.trim();if(!name)return;
  const item={id:crypto.randomUUID(),name};const next=[...projects,item];
  try{localStorage.setItem(projectKey,JSON.stringify(next));setProjects(next);setProjectName('');setCreatingProject(false);chooseProject(item.id);}
  catch{setError('Device storage is full. Could not save the project.');}
 }
 function pinProject(id){
  const next=projects.map(p=>p.id===id?{...p,pinned:!p.pinned}:p);
  try{localStorage.setItem(projectKey,JSON.stringify(next));setProjects(next);}
  catch{setError('Could not save the project pin.');}
 }
 function openProviders(){setError('');setShowChats(false);setView('providers');}
 function backToChat(){setView('chat');setError('');}
 function navigate(next){setMenuOpen(false);setShowChats(false);setError('');setView(next);}
 useEffect(()=>{
  if(!menuOpen)return;
  const close=event=>{if(event.key==='Escape')setMenuOpen(false);};
  window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);
 },[menuOpen]);
 function useConnection(id){select(id);backToChat();}
 function chooseModel(value){
  try{
   const [id,model]=JSON.parse(value),provider=providers.find(p=>p.id===id);
   if(provider)void saveConnection({...provider,model}).catch(e=>setError(e.message));
  }catch(e){setError(e.message);}
 }
 async function saveGitHub(token){
  if(!vault)throw Error('Enable or unlock encrypted storage first.');
  await storeConnections([...connections.filter(c=>c.id!=='service-github'),{id:'service-github',kind:'service',token}]);
 }
 async function attachFiles(files){
  if(pending||readingAttachments||!files.length)return;
  const scope=attachmentScope.current;
  const supported=/\.(?:txt|md|markdown|html?|css|js|ts|json|csv|py|svg|png|jpe?g|gif|webp|pdf|docx|xlsx)$/i;
  if(files.some(f=>!supported.test(f.name)||f.size>10000000)||attachments.length+files.length>12){setError('Attach up to 12 supported files, each up to 10 MB.');return;}
  setReadingAttachments(true);
  try{const added=await Promise.all(files.map(async f=>{
   const ext=f.name.split('.').at(-1).toLowerCase(),mime=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'})[ext];
   if(mime){const [upload]=await readUploads([f]);return {name:f.name,size:f.size,image:{type:'image',mimeType:mime,data:upload.data}};}
   const content=await (await import('./readDocument.js')).readDocument(f);
   return {name:f.name,size:new TextEncoder().encode(content).length,content};
  }));
   if([...attachments,...added].reduce((n,f)=>n+f.size,0)>500000){setError('Attachments must total 500 KB after text extraction and photo preparation.');return;}
   if(scope===attachmentScope.current){setAttachments(current=>[...current,...added]);setError('');}
  }catch(error){if(scope===attachmentScope.current)setError(error.message||'Could not read the attachment.');}
  finally{if(scope===attachmentScope.current)setReadingAttachments(false);}
 }
 async function send(event,launch=null){
  event.preventDefault();
  const content=(launch?.prompt||draft).trim();
  const custom=launch?.agent||chat?.customAgent;
  let provider;try{provider=custom?.model?customAgents.connection(custom.model):selected;}catch(e){setError(e.message);return;}
  if(!content||!provider?.model||controller.current||readingAttachments){if(!provider?.model)setError('Connect a provider and select a model first.');return;}
  const request=new AbortController();
  controller.current=request;
  setError('');setPending(content);setPartial(null);setDraft('');messages.current?.follow();
  pendingAt.current=new Date().toISOString();
  const attached=attachments.filter(f=>!f.image).map(f=>'--- '+f.name+' ---\n'+f.content).join('\n\n');
  const images=attachments.filter(f=>f.image).map(f=>f.image);
  const history=[...(chat?.messages||[]),{role:'user',content,at:pendingAt.current,...(attached?{referenceContext:'\n\nAttached files:\n'+attached}: {}),...(images.length?{images}: {})}];
  let latest=null;
  try{
   const signal=AbortSignal.any([request.signal,AbortSignal.timeout(90000)]);
   const create=skillCreateRequest(content);
   let reply;
   if(create!==null){
    if(!create)reply='Describe the skill you want to create, for example `/skill Review pull requests for security issues`.';
    else{
     const generated=await runPiChat(selected,[{role:'user',content:skillChatPrompt(create)}],signal,()=>{});
     reply=await saveGeneratedSkill(generated,skillLibrary);
    }
   }else{
    history[history.length-1].referenceContext=(history[history.length-1].referenceContext||'')+skillReferences(content,skillLibrary)+(custom?.id==='seo'?'':await browserLinkContext(content,signal));
    reply=await runPiChat(provider,history.slice(-31),signal,update=>{latest=update;setPartial(update);},{github:github?.token,instructions:custom?.instructions,seo:custom?.id==='seo'});
   }
   const entry={id:chat?.id||crypto.randomUUID(),projectId,...(custom?{customAgent:custom}:{}),title:chat?.title||content.split('\n')[0].slice(0,50),messages:[...history,{role:'assistant',content:reply,at:new Date().toISOString(),...(latest?.events.length?{events:latest.events}:{}),...(latest?.parts.length?{parts:latest.parts}:{})}].slice(-50)};
   const next=[entry,...chats.filter(item=>item.id!==entry.id)].slice(0,20);
   setChats(next);activate(entry.id);clearAttachments();
   try{localStorage.setItem(chatKey,JSON.stringify(next));}catch{setError('Device storage is full. This reply is available in the current tab.');}
  }catch(error){
   if(!request.signal.aborted)setError(error.name==='TimeoutError'?'The provider request timed out. Try again.':error.message);
   setDraft(content);
  }finally{controller.current=null;setPending(null);setPartial(null);}
 }

 const vaultControls=<ConnectionVault hasVault={hasVault} locked={locked} busy={vaultBusy}
    onCreate={passphrase=>withVault(async()=>{const next=await createVault(passphrase);await saveVault(next,connections);setVault(next);setHasVault(true);})}
    onUnlock={passphrase=>withVault(async()=>{const next=await unlockVault(passphrase);setVault(next.vault);setConnections(next.connections);})}
    onLock={()=>{setVault(null);setConnections([]);select('');setAuthorizedKey(null);}}
    onReset={()=>{if(confirm('Delete all saved connections on this device?')){removeVault();setHasVault(false);setError('');}}}/>;
 return <div className={'shell'+(navigator.userAgent.includes('GoodstuffAndroid')?' android-app':'')}>
  <header className="topbar"><div className="brand"><img src="./icon.svg" width="31" height="31" alt=""/><div><b>Goodstuff-Work</b><small>Standalone</small></div></div>
   {view==='chat'&&<div className="panel-controls"><button type="button" className="button icon" aria-label="Open chat sidebar" onClick={()=>setDrawer(current=>current==='chats'?'':'chats')}><PanelLeft size={20}/></button><button type="button" className="button icon" aria-label="Open workspace panel" onClick={()=>setDrawer(current=>current==='workspace'?'':'workspace')}><PanelRight size={20}/></button></div>}
   <nav className="desktop-nav" aria-label="Workbench">{view!=='chat'?<button type="button" className="button secondary" onClick={backToChat}><ArrowLeft size={17} aria-hidden="true"/> Back to chat</button>:<>
    <button type="button" className="button" aria-current="page" onClick={backToChat}><MessageSquare size={17}/> Chat</button><button type="button" className="button" disabled={!!pending} onClick={openProviders}><Settings2 size={17}/> Providers</button>
    <button type="button" className="button" disabled={!!pending} onClick={()=>{setError('');setView('connectors');}}>Connectors</button>
    <button type="button" className="button" disabled={!!pending} onClick={()=>navigate('custom-agents')}><Bot size={17}/> Custom Agents</button>
    <button type="button" className="button" disabled={!!pending} onClick={()=>navigate('library')}><BookOpen size={17}/> Library</button>
    <button type="button" className="button" disabled={!!pending} onClick={()=>{setError('');setView('skills');}}><BookOpen size={17}/> Skills</button>
    <button type="button" className="button" disabled={!!pending} onClick={()=>navigate('backup')}><Download size={17}/> Backup</button>
    <button type="button" className="button appearance-nav" aria-label="Appearance" disabled={!!pending} onClick={()=>{setError('');setView('appearance');}}><Palette size={17}/> <span>Appearance</span></button>
   </>}</nav>
   <button type="button" className="button secondary mobile-menu-toggle" aria-label={menuOpen?'Close menu':'Open menu'} aria-expanded={menuOpen} aria-controls="mobile-workbench-menu" onClick={()=>setMenuOpen(open=>!open)}>{menuOpen?<X size={20}/>:<Menu size={20}/>} <span>Menu</span></button>
   {menuOpen&&<><button className="menu-backdrop" type="button" aria-label="Close menu" onClick={()=>setMenuOpen(false)}/>
    <nav id="mobile-workbench-menu" className="mobile-menu" aria-label="Workbench menu">
     {[[ 'chat','Chat',MessageSquare],['projects','Projects',FolderOpen],...(window.GoodstuffDevice?[['desktop','Connect desktop',PanelRight]]:[]),['providers','Providers',Settings2],['connectors','Connectors',Settings2],['custom-agents','Custom Agents',Bot],['library','Library',BookOpen],['skills','Skills',BookOpen],['appearance','Appearance',Palette],['backup','Backup',Download]].map(([id,label,Icon])=><button type="button" key={id} className="button" aria-current={view===id?'page':undefined} disabled={!!pending&&id!=='chat'} onClick={()=>id==='projects'?(setMenuOpen(false),setView('chat'),setDrawer('chats')):navigate(id)}><Icon size={19} aria-hidden="true"/>{label}</button>)}
    </nav></>}
   {installEvent&&<button type="button" className="button secondary install" onClick={async()=>{await installEvent.prompt();setInstallEvent(null);}}><Download size={16}/> Install</button>}
  </header>
  {view==='backup'?<main className="settings-page"><ProfileBackupSettings local/></main>:view==='library'?<main className="settings-page"><LocalLibrary onUse={content=>{backToChat();setDraft(content);requestAnimationFrame(()=>composer.current?.focus());}}/></main>:view==='custom-agents'?<main className="settings-page">{error&&<p role="alert" className="error">{error}</p>}<CustomAgentsWorkspace api={customAgents.api} projects={projects} projectId={projectId} fail={e=>setError(e.message)} onRun={async(id,prompt,scope)=>{const agent=customAgents.get(id);if(!agent)throw Error('Agent not found');chooseProject(scope);newChat();backToChat();setLaunchRequest({agent,prompt});}}/></main>:view==='desktop'?<main className="settings-page"><section className="direct-settings"><h1>Connect to desktop</h1><p>Connect both devices to the same Tailscale network. On the laptop, choose Pair a phone and scan its QR code once.</p><PairScanner onFound={value=>window.GoodstuffDevice?.connect(value)}/><p>After pairing, this app opens the full desktop workspace automatically. Android Back returns to local chats.</p><form className="connection-form" onSubmit={event=>{event.preventDefault();setError('');window.GoodstuffDevice?.connect(desktopAddress.trim());}}><label>Pairing link (manual fallback)<input type="url" required placeholder="https://computer.tailnet.ts.net:8443/#pair=…" value={desktopAddress} onChange={event=>setDesktopAddress(event.target.value)}/></label><button type="submit" className="button secondary">Pair with link</button></form>{error&&<p role="alert" className="error">{error}</p>}</section></main>:view==='skills'?<main className="settings-page">
   {error&&<p role="alert" className="error">{error}</p>}
   <SkillsSettings api={skillLibrary.api} fail={e=>setError(e.message)} onUse={()=>{setView('chat');setDraft('/skill ');requestAnimationFrame(()=>composer.current?.focus());}}/>
  </main>:view==='appearance'?<main className="settings-page">
   {error&&<p role="alert" className="error">{error}</p>}
   <ThemeSettings {...themeSettings} fail={e=>setError(e.message)}/>
  </main>:view==='connectors'?<main className="settings-page">
   {error&&<p role="alert" className="error">{error}</p>}
   {vaultControls}
   {!locked&&<GitHubConnection token={github?.token} disabled={!vault||vaultBusy} onSave={saveGitHub} onRemove={()=>storeConnections(connections.filter(c=>c.id!=='service-github'))}/>}
  </main>:view==='providers'?<main className="settings-page">
   {error&&<p role="alert" className="error">{error}</p>}
   <ConnectionVault hasVault={hasVault} locked={locked} busy={vaultBusy}
    onCreate={passphrase=>withVault(async()=>{const next=await createVault(passphrase);await saveVault(next,connections);setVault(next);setHasVault(true);})}
    onUnlock={passphrase=>withVault(async()=>{const next=await unlockVault(passphrase);setVault(next.vault);setConnections(next.connections);})}
    onLock={()=>{setVault(null);setConnections([]);select('');setAuthorizedKey(null);}}
    onReset={()=>{if(confirm('Delete all saved provider connections on this device?')){removeVault();setHasVault(false);setError('');}}}/>
   {!locked&&<ProviderConnections connections={providers} onSave={saveConnection} onRemove={id=>storeConnections(connections.filter(item=>item.id!==id))} onUse={useConnection} authorizedKey={authorizedKey} onAuthorizationUsed={()=>setAuthorizedKey(null)} disabled={vaultBusy}/>}
  </main>:<main className={'workspace'+(drawer==='workspace'?' panel-open':'')}>
   {drawer&&<button type="button" className="drawer-backdrop" aria-label="Close panel" onClick={()=>setDrawer('')}/>}
   <aside className={'history'+(drawer==='chats'?' drawer-open':'')} aria-label="Chat sidebar"><div className="drawer-heading"><b>Workspace</b><button type="button" className="button icon" aria-label="Close chat sidebar" onClick={()=>setDrawer('')}><X size={19}/></button></div>
    <div className="sidebar-projects"><button type="button" className="button secondary" disabled={!!pending} onClick={()=>{setDrawer('');navigate('custom-agents');}}><Bot size={16}/> Custom Agents</button>
     {projects.some(p=>p.pinned)&&<><button type="button" className="sidebar-section-toggle" aria-expanded={sidebarSections.pinned} onClick={()=>setSidebarSections(s=>({...s,pinned:!s.pinned}))}>{sidebarSections.pinned?<ChevronDown size={14}/>:<ChevronRight size={14}/>} Pinned</button>
      {sidebarSections.pinned&&projects.filter(p=>p.pinned).map(p=>sidebarProject(p,'pinned'))}</>}
     <div className="sidebar-heading"><button type="button" className="sidebar-section-toggle" aria-expanded={sidebarSections.projects} onClick={()=>setSidebarSections(s=>({...s,projects:!s.projects}))}>{sidebarSections.projects?<ChevronDown size={14}/>:<ChevronRight size={14}/>} Projects</button><button type="button" className="button icon" aria-label="Create project" onClick={()=>{setCreatingProject(value=>!value);setSidebarSections(s=>({...s,projects:true}));}}><Plus size={18}/></button></div>
     {creatingProject&&<form className="project-create" onSubmit={createProject}><input aria-label="Project name" autoFocus maxLength={80} placeholder="Project name" value={projectName} onChange={event=>setProjectName(event.target.value)}/><button type="submit" className="button primary" disabled={!projectName.trim()}>Create</button></form>}
     <button type="button" className="button project-choice" aria-current={!projectId?'page':undefined} onClick={()=>chooseProject('')} disabled={!!pending}>All chats</button>
     {sidebarSections.projects&&projects.map(item=>sidebarProject(item,'projects'))}
    </div><button type="button" className="button secondary" onClick={newChat} disabled={!!pending}><Plus size={16}/> New chat{project?' in '+project.name:''}</button>
    {visibleChats.length>0&&<><button type="button" className="button secondary history-toggle" aria-expanded={showChats} aria-controls="standalone-recent-chats" onClick={()=>setShowChats(value=>!value)}><ChevronDown size={16} aria-hidden="true"/> Recent chats</button>
     <nav id="standalone-recent-chats" aria-label="Recent chats" data-expanded={showChats}>{visibleChats.map(item=><button type="button" className="button" key={item.id} title={item.title} aria-current={item.id===active?'page':undefined} onClick={()=>openChat(item.id)} disabled={!!pending}>{item.title}</button>)}</nav>
    </>}
   </aside>
   <section className="chat" aria-label="Chat">
    <ChatHistory key={chat?.id||'new'} ref={messages} sessionKey={chat?.id||'new'} positions={scrollPositions} empty={!chat&&!pending}>
     {chat?.messages.map((message,index)=><article key={index} className={message.role} {...(message.role==='user'?{'data-chat-turn':true,'data-chat-label':message.content?.slice(0,100)}:{})}>
      {message.role==='user'?<UserMessage text={message.content} at={message.at}/>:<>
       <div className="message-meta"><span>Assistant</span><MessageTime at={message.at}/></div>
       <AssistantReply message={message}/>
      </>}</article>)}
     {pending&&<><article className="user" data-chat-turn data-chat-label={pending.slice(0,100)}><UserMessage text={pending} at={pendingAt.current}/></article><article className="assistant"><span>Assistant</span><AssistantReply message={partial||{}} streaming/><p className="agent-running" role="status"><AgentSpinner/>Working…</p></article></>}
     {!chat&&!pending&&<div className="welcome"><img src="./brand-mark.svg" width="74" height="74" alt=""/><h1>What are we working on?</h1>
      {locked?<button type="button" className="button primary" onClick={openProviders}><Lock size={16}/> Unlock connections</button>:!selected?<button type="button" className="button primary" onClick={openProviders}>Connect a provider</button>:null}
     </div>}
    </ChatHistory>
    <div className="compose-area">
     {!chat&&selected&&!pending&&<div className="suggestions" aria-label="Quick suggestions">{suggestions.map(([label,prompt])=><button type="button" className="button secondary" key={label} onClick={()=>{setDraft(current=>current?current+'\n\n'+prompt:prompt);composer.current?.focus();}}>{label}</button>)}</div>}
     {error&&<p role="alert" className="error">{error}</p>}
     <form className="composer" onSubmit={send} onDragOver={e=>{if(isFileDrag(e.dataTransfer))e.preventDefault();}}
      onDrop={e=>{if(isFileDrag(e.dataTransfer)){e.preventDefault();void attachFiles(Array.from(e.dataTransfer.files));}}}>
      {!!attachments.length&&<div className="attachment-list">{attachments.map((f,i)=><button type="button" key={i} onClick={()=>setAttachments(a=>a.filter((_,j)=>i!==j))}>{f.name} ×</button>)}</div>}
      <textarea ref={composer} rows={3} maxLength={32000} aria-label="Message" placeholder="Ask a question or describe a task…" value={draft} onChange={event=>setDraft(event.target.value)} disabled={!!pending}
       onKeyDown={event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.nativeEvent.isComposing){event.preventDefault();event.currentTarget.form.requestSubmit();}}}/>
      <div className="composer-bar">
       <input hidden ref={attachmentInput} type="file" multiple accept={standaloneAttachmentTypes} onChange={e=>{void attachFiles(Array.from(e.target.files||[]));e.target.value='';}}/>
       <span className="mobile-desktop-attach"><button type="button" className="button secondary" disabled={!!pending} onClick={()=>attachmentInput.current?.click()}><Upload size={16}/> Attach</button></span>
       <MobileAttachMenu photoLimit={400000} onError={e=>setError(e.message)} accept={standaloneAttachmentTypes} disabled={!!pending||readingAttachments} onFiles={files=>void attachFiles(files)} onProject={()=>{backToChat();setDrawer('chats');}} onConnections={()=>navigate('connectors')} sections={[['saved','Saved items']]} loadItems={async view=>view.kind==='skills'?skillLibrary.all().filter(s=>s.enabled):readLocalLibrary()} onSelect={async(view,item)=>{const text=view.kind==='skills'?'/'+item.name+' ':item.content;setDraft(current=>current+(current&&!/\s$/.test(current)?' ':'')+text);}}/>
       {selected?<ModelPicker providers={providers} selected={selected} disabled={!!pending} onChoose={chooseModel}/>:<button className="button secondary" type="button" onClick={openProviders}>{locked&&chat?'Unlock connections':'Providers'}</button>}
       {selected&&!selected.model&&<button type="button" className="button secondary" onClick={openProviders}>Choose a model</button>}
       {pending?<button type="button" className="button primary icon" aria-label="Stop request" onClick={()=>controller.current?.abort()}><Square size={17}/></button>:<button type="submit" className="button primary icon" aria-label="Send message" disabled={!selected?.model||!draft.trim()||readingAttachments}><ArrowUp size={19}/></button>}
      </div>
     </form>
     <a className="credit" href="https://goodstuffdesigns.co.za/" {...(navigator.userAgent.includes('GoodstuffAndroid')?{}:{target:'_blank',rel:'noopener noreferrer'})}>Powered By Goodstuff Designs</a>
    </div>
   </section>
   <aside className={'workspace-panel'+(drawer==='workspace'?' drawer-open':'')} aria-label="Workspace panel"><div className="drawer-heading"><b>{project?.name||'All chats'}</b><button type="button" className="button icon" aria-label="Close workspace panel" onClick={()=>setDrawer('')}><X size={19}/></button></div>
    <div className="panel-tabs" role="tablist" aria-label="Workspace tabs"><button type="button" role="tab" aria-selected={panelTab==='files'} onClick={()=>setPanelTab('files')}><FolderOpen size={16}/> Files</button><button type="button" role="tab" aria-selected={panelTab==='responses'} onClick={()=>setPanelTab('responses')}><FileText size={16}/> Responses</button></div>
    {panelTab==='files'?<LocalFilesPanel key={projectId} files={files} setFiles={setFiles} projectId={projectId} storageKey={fileKey} onAddToMessage={content=>{setDraft(current=>current+'\n\n'+content.slice(0,12000));setDrawer('');composer.current?.focus();}}/>:<div className="panel-content">{chat?.messages.filter(message=>message.role==='assistant').length?chat.messages.filter(message=>message.role==='assistant').map((message,index)=><details className="response-item" key={index}><summary>Response {index+1}</summary><Reply content={message.content||''}/></details>):<p className="muted">Responses from this chat appear here.</p>}</div>}
   </aside>
  </main>}
  <MobileShortcuts active={view==='chat'?(drawer==='chats'?'Projects':'Chat'):view==='custom-agents'?'Custom Agents':view==='library'?'Library':''} onNavigate={label=>{if(pending)return;if(label==='Chat'){setDrawer('');backToChat();}else if(label==='Projects'){backToChat();setDrawer('chats');}else navigate(label==='Library'?'library':'custom-agents');}}/>
 </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
if(import.meta.env.PROD&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
