import ComposerAddMenu from './ComposerAddMenu.jsx';
import React,{useState,useEffect,useRef,useCallback,useMemo,lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import WorkAuthGate from './WorkAuthGate.jsx';
import {useMobileSurface} from './mobileViewport.js';
import {normalizeSidebarLayout, sidebarLayoutKey, SidebarCustomization} from './SidebarCustomization.jsx';
import {reconcileSessions} from './session-state.js';
import {House,Folder,BookOpen,Layers,Workflow,Plug,LayoutDashboard,FolderClosed,Cpu,Cable, Settings,Plus,PanelLeftClose,PanelLeftOpen,PanelRightClose,PanelRightOpen,Maximize2,Minimize2,Globe,TerminalSquare,FileCode,FileText,ChevronDown,ChevronRight,Search,MessageSquare,Clock,Activity,Square,ArrowUp,Paperclip,MoreHorizontal,GitBranch,FileDiff, X,RefreshCw,ExternalLink,Check,Play,Pause,Trash2,Monitor,PanelTop,FolderOpen,Command,ArrowLeft,ArrowRight,CalendarClock,Shield,Download,Code2,ListChecks,SlidersHorizontal,Inbox,Pin,PinOff,AtSign,Mail,FileBox,PanelLeft,PanelRight,Command as CommandIcon} from 'lucide-react';
import './style.css';
import './composer.css';
import './interface.css';
import ChatFilePreview,{ChatFileCards,GeneratedChatImages} from './ChatFilePreview.jsx';
import {Image as ImageIcon} from 'lucide-react';
import MessageActions from './MessageActions.jsx';
import AgentActivity,{AgentSpinner,AgentActivityPanel,groupActivityParts} from './AgentActivity.jsx';
import MessageClamp from './MessageClamp.jsx';
import ChatHistory from './ChatHistory.jsx';
import StreamingText from './StreamingText.jsx';
import MessageTime from './MessageTime.jsx';
import ProfilePhoto from './ProfilePhoto.jsx';
import ThemeSettings from './ThemeSettings.jsx';
import {useThemes} from './useThemes.js';
import ConnectionsPanel from './ConnectionsPanel.jsx';
import McpPanel from './McpPanel.jsx';
import DesktopSettings from './DesktopSettings.jsx';
import SupportStatus from './SupportStatus.jsx';
import UsageSummary from './UsageSummary.jsx';
import ReferenceFileSettings from './ReferenceFileSettings.jsx';
import ModelSelector from './ModelSelector.jsx';
import {MessageMarkdown} from './DocumentPreview.jsx';
import GitHubPage from './GitHubPage.jsx';
import {OfficePreview,TextPreview,VideoPreview,isRenderableText} from './DocumentPreview.jsx';
import FileOpenActions from './FileOpenActions.jsx';
import FileTypeIcon from './FileTypeIcon.jsx';
import {FilePlus,FolderPlus,Pencil,Upload} from 'lucide-react';
import ProjectPreviewActions from './ProjectPreviewActions.jsx';
import PhoneFileBrowserAction from './PhoneFileBrowserAction.jsx';
import ProjectOverview from './ProjectOverview.jsx';
import ProjectForm from './ProjectForm.jsx';
import ProjectIcon from './ProjectIcon.jsx';
import ArchivedProjects from './ArchivedProjects.jsx';
import {InfoPanel,HelpPanel} from './InfoHelp.jsx';
import {sessionAge as time,byActivity} from './session-time.mjs';
import {projectSidebarSessions} from './sidebar-state.mjs';
import ComposerProjectSelector from './ComposerProjectSelector.jsx';
import {attachmentTypes,readUploads,supportedUpload,isFileDrag} from './uploads.js';
import {ProviderSettings} from './ProviderSettings.jsx';
import SkillsSettings,{SkillProposal} from './SkillsSettings.jsx';
import './workspace.css';
import Terminal from './Terminal.jsx';
import {ComposerInput} from './ComposerInput.jsx';
import ArtifactPanel from './ArtifactPanel.jsx';
import DeviceViewport,{ViewportSelector} from './DeviceViewport.jsx';
import {useLiveDocument} from './useLiveDocument.jsx';
import TriggerPanel,{TriggerForm,WebhookSecret} from './TriggerPanel.jsx';
import InboxView from './Inbox.jsx';
import ChangePreview from './ChangePreview.jsx';
import StoredChangePreview from './StoredChangePreview.jsx';
import {makeChangePatch} from './change-preview.mjs';
import DailyAutomationIdeas from './DailyAutomationIdeas.jsx';
import {inboxCounts} from '../server/inbox-types.mjs';
import SelfEditPanel from './SelfEditPanel.jsx';
import EmailPanel from './EmailPanel.jsx';
import CommandPalette from './CommandPalette.jsx';
import MobilePairing from './MobilePairing.jsx';
import CouncilPanel from './CouncilPanel.jsx';
import DeepResearchWorkspace,{useResearchRuns} from './DeepResearchWorkspace.jsx';
import LibraryWorkspace from './LibraryWorkspace.jsx';
import {useSoloDev} from './useSoloDev.js';
import SoloDevSettings from './SoloDevSettings.jsx';
import SoloDevWorkspace from './SoloDevWorkspace.jsx';
import ProfileBackupSettings from './ProfileBackupSettings.jsx';
import CustomAgentsWorkspace from './CustomAgentsWorkspace.jsx';
import {MobileAttachMenu,MobileShortcuts} from './MobileComposerControls.jsx';
import {FileSearch} from 'lucide-react';
import {ReferenceContext,ReferenceChip,ReferenceButton,ReferenceMenu,useReferences,selectionDraft,dragReference,REF_MIME} from './ReferenceContext.jsx';
import CreateTab from './custom-tabs/CreateTab.jsx';
import CustomTabPanel from './custom-tabs/CustomTabPanel.jsx';
import {tabIcons} from './custom-tabs/registry.jsx';
import './custom-tabs/custom-tabs.css';
const Editor=lazy(()=>import('./Editor.jsx').then(m=>({default:m.Editor})));
const DiffEditor=lazy(()=>import('./Editor.jsx').then(m=>({default:m.DiffEditor})));
const uid=()=>crypto.randomUUID();
const getStored=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
async function api(url,method='GET',data){const r=await fetch('/api/'+url,{method,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const v=await r.json();if(!r.ok)throw Error(v.error||'Request failed');return v;}
const optionalSidebarTools=[
 ['Home',House],['Automations',Workflow],['Deep Research',FileSearch],['Custom Agents',Layers],
 ['Library',BookOpen],['Inbox',Inbox],['Self edit',Code2],['GitHub',GitBranch],['Agents',Cpu],
 ['Connections',Cable],['Archived',FolderClosed],['Solo Dev',FileText],['Pair a phone',Monitor]
];
const sidebarToolNames=optionalSidebarTools.map(([name])=>name);
const kinds=[['files','Files',Folder],['browser','Browser',Globe],['terminal','Terminal',TerminalSquare],['council','Council',MessageSquare],['review','Changes',FileDiff],['artifacts','Artifacts',FileBox],['activity','Activity',Activity]];
function IconButton({icon:Icon,label,onClick,active=false,disabled=false,panelToggle=false}){return <button type="button" className={'icon-btn'+(active?' selected':'')+(panelToggle?' mobile-panel-toggle':'')} title={label} aria-label={label} onClick={onClick} disabled={disabled}><Icon size={17} strokeWidth={1.5}/></button>}
function Modal({title,close,children}){return <div className="overlay" onMouseDown={close}><section className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={e=>e.stopPropagation()}><header><h2>{title}</h2><IconButton icon={X} label="Close" onClick={close}/></header>{children}</section></div>}
function WorkbenchMark({size=24}){return <img src="/icon.svg" width={size} height={size} alt=""/>}

const quickActions=[
 {label:'Plan a task',icon:ListChecks,prompt:'Help me turn this task into an implementation plan: '},
 {label:'Explore the codebase',icon:FolderOpen,prompt:'Give me a tour of this codebase. Point out the main entry points, how the pieces fit together, and where to start reading.'},
 {label:'Review changes',icon:FileDiff,prompt:'Review the current changes for bugs, regressions, and missing coverage. List actionable findings with file references.'},
 {label:'Draft documentation',icon:FileText,prompt:'Help me draft documentation for: '},
];
function AgentGlyph({agent}){
 if(agent==='codex')return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 6 5 4-5 4m7 0h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
 if(agent==='claude')return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2v16M2 10h16M4.4 4.4l11.2 11.2M4.4 15.6 15.6 4.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>;
 return <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2c.8 4.5 3.5 7.2 8 8-4.5.8-7.2 3.5-8 8-.8-4.5-3.5-7.2-8-8 4.5-.8 7.2-3.5 8-8Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg>;
}
function Picker({label,icon,value,options,onChange,display,detail}){
 const [open,setOpen]=useState(false),ref=useRef(null);
 useEffect(()=>{if(!open)return;const close=e=>{if(!ref.current?.contains(e.target))setOpen(false);};const key=e=>{if(e.key==='Escape')setOpen(false);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key);};},[open]);
 return <div className={"composer-picker "+label.toLowerCase()+"-picker"} ref={ref}><button className="picker-trigger" title={detail||label + ": " + (options.find(o=>o.value===value)?.label||label)} aria-label={label} aria-description={detail||options.find(o=>o.value===value)?.label||label} aria-expanded={open} aria-haspopup="listbox" onClick={()=>setOpen(!open)}>{icon}<span>{display||options.find(o=>o.value===value)?.label||label}</span><ChevronDown size={13}/></button>
 {open&&<div className="picker-menu" role="listbox" aria-label={label}>{options.map(o=><button key={o.value} role="option" aria-selected={o.value===value} onClick={()=>{onChange(o.value);setOpen(false);}}><span>{o.label}{o.detail&&<small>{o.detail}</small>}</span>{o.value===value&&<Check size={15}/>}</button>)}</div>}</div>
}
function Avatar({photo}){return <span className="avatar" aria-hidden="true"><img src={photo||'/icon.svg'} alt=""/></span>}
const shortcut=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘K':'Ctrl K';
const defaultBrowserHome='https://goodstuffdesigns.co.za/';
function browserHomeUrl(raw){
 const text=raw.trim();
 if(!text)return '';
 try{
  const url=new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text)?text:'https://'+text);
  if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)return url.href;
 }catch{}
 return '';
}
function App(){
 useMobileSurface({stableBackground:true});
 const themeSettings=useThemes();
 const [state,setState]=useState({projects:[],sessions:[],agents:[],schedules:[]});
 const [sidebarSections,setSidebarSections]=useState({pinned:false,projects:false,recent:false});
 const [suggestion,setSuggestion]=useState(null);
 async function pinProject(project){
  try{await api('projects/pin','POST',{id:project.id,pinned:!project.pinned});await refresh();}catch(e){fail(e);}
 }
 const ordinaryProjects=state.projects.filter(p=>p.kind!=='self');
 const orderedProjects=[...ordinaryProjects].sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
 const pinnedProjects=orderedProjects.filter(project=>project.pinned);
 const recentSessions=byActivity(state.sessions);
 function toggleSidebarSection(section){setSidebarSections(current=>({...current,[section]:!current[section]}));}
 const [profile,setProfile]=useState(()=>getStored('wb-profile','Goodstuff Designs'));
 const [profilePhoto,setProfilePhoto]=useState(()=>getStored('wb-profile-photo',''));
 function updateProfilePhoto(photo){localStorage.setItem('wb-profile-photo',JSON.stringify(photo));setProfilePhoto(photo);}
 const [locked,setLocked]=useState(false),[token,setToken]=useState('');
 const [error,setError]=useState(''),[page,setPage]=useState(()=>{const p=sessionStorage.getItem('wb-reload-page');sessionStorage.removeItem('wb-reload-page');return p||'New session';}),[sessionId,setSessionId]=useState(null);
 const [projectId,setProjectId]=useState(()=>getStored('wb-project',null));
 const [left,setLeft]=useState(()=>getStored('wb-left',true)),[right,setRight]=useState(()=>getStored('wb-right',false)),[full,setFull]=useState(false);
 const [width,setWidth]=useState(()=>getStored('wb-width',560));
 const [tabs,setTabs]=useState(()=>getStored('wb-tabs',[])),[active,setActive]=useState(()=>getStored('wb-active',null));
 const shownAgentBrowser=useRef(null);
 useEffect(()=>{
  const tab=tabs.findLast(t=>t.type==='browser'&&t.sessionId===sessionId);
  if(!tab){shownAgentBrowser.current=null;return;}
  if(shownAgentBrowser.current===tab.id)return;
  shownAgentBrowser.current=tab.id;setActive(tab.id);setRight(true);setFull(false);setMobileDock(window.innerWidth<=900);
 },[sessionId,tabs]);
 const [phone,setPhone]=useState(()=>window.innerWidth<=900);
 const [mobileNav,setMobileNav]=useState(false),[mobileDock,setMobileDock]=useState(false);
 useEffect(()=>{const resize=()=>{const small=window.innerWidth<=900;setPhone(small);if(!small){setMobileNav(false);setMobileDock(false);}};window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
 const [webhookSecret,setWebhookSecret]=useState(null);
 const [previewFile,setPreviewFile]=useState(null);
 const [fullscreenArtifact,setFullscreenArtifact]=useState(null);
 const [modal,setModal]=useState(''),[menu,setMenu]=useState(false),[expandedProjects,setExpandedProjects]=useState({});
 useEffect(()=>window.workbenchDesktop?.onPairPhone?.(()=>setModal('mobile-pair')),[]);
 const [draft,setDraft]=useState(''),[agent,setAgent]=useState('pi'),[busy,setBusy]=useState(false),[search,setSearch]=useState('');
 const [optimistic,setOptimistic]=useState(null);
 const [imageMode,setImageMode]=useState(false);
 const [model,setModel]=useState(()=>getStored('wb-models',{}).pi||''),[mode,setMode]=useState('build');
 const [providerRevision,setProviderRevision]=useState(0);
 const [effort,setEffort]=useState(()=>getStored('wb-codex-effort',''));
 function changeEffort(value){setEffort(value);localStorage.setItem('wb-codex-effort',JSON.stringify(value));}
 const [models,setModels]=useState([]),[customModel,setCustomModel]=useState('');
 const composerRef=useRef(null);
 const messagesRef=useRef(null);
 const scrollPositions=useRef(new Map());
 const [toolsOpen,setToolsOpen]=useState(false);
 const [sidebarLayout,setSidebarLayout]=useState(()=>normalizeSidebarLayout(getStored(sidebarLayoutKey,null),sidebarToolNames));
 const [editingProject,setEditingProject]=useState(null);
 const [settingsSection,setSettingsSection]=useState('Profile');
 const [browserHome,setBrowserHome]=useState(()=>browserHomeUrl(getStored('wb-browser-home',''))||defaultBrowserHome);
 async function deleteSession(session){
  if(!confirm('Delete this session and its message history?'))return;
  try{
   await api('session/action','POST',{id:session.id,action:'delete'});
   if(sessionId===session.id){
    if(page==='Session')newSession();
    else{setSessionId(null);resetComposer();}
   }
   await refresh();
  }catch(error){fail(error);}
 }
 async function deleteProject(project){
  if(!confirm(project.kind==='self'?'Remove '+project.name+' from Goodstuff-Work? Its chats and local folder will be kept.':'Remove '+project.name+' and its Workbench sessions and automations? Its local folder will be kept.'))return;
  try{
   await flushEdits();
   await api('projects','DELETE',{id:project.id});
   for(const tab of tabs.filter(tab=>tab.projectId===project.id&&tab.type==='browser'))window.workbenchDesktop?.browserClose(tab.id);
   if(projectId===project.id){go('Projects');setProjectId(null);}
   await refresh();
  }catch(error){fail(error);}
 }
 async function archiveProject(project){
  try{await flushEdits();await api('projects/archive','POST',{id:project.id,action:'archive'});for(const tab of tabs.filter(item=>item.projectId===project.id&&item.type==='browser'))window.workbenchDesktop?.browserClose(tab.id);if(projectId===project.id){setProjectId(null);setSessionId(null);go('Projects');}await refresh();}catch(error){fail(error);}
 }
 function githubAssist(projectId,repository,item){
  newSession();setProjectId(projectId);setMode('plan');
  setDraft(item
   ?['Help me understand this GitHub '+(item.kind==='pr'?'pull request':'issue')+' and propose next steps.', repository+' #'+item.number+' · '+item.title, item.url, item.body].join('\n\n')
   :'Help me with the GitHub repository '+repository+'. ');
 }
 const [selectedLibrary,setSelectedLibrary]=useState([]),[connectedContext,setConnectedContext]=useState([]);
 const [selectedSkills,setSelectedSkills]=useState([]);
 const [modelPreferences,setModelPreferences]=useState(()=>getStored('wb-model-preferences',{}));

 function addSkill(name,projectId){setSelectedSkills(current=>current.some(skill=>skill.name===name&&skill.projectId===projectId)?current:[...current,{name,projectId}]);}
 function updateModelPreferences(runtime,choices){
  const next={...modelPreferences,[runtime]:choices};
  setModelPreferences(next);
  localStorage.setItem('wb-model-preferences',JSON.stringify(next));
 }
 useEffect(()=>{let live=true;setModels([]);api('composer/models?agent='+encodeURIComponent(agent)).then(r=>{if(live){setModels(r.models);if(agent==='pi')setModel(current=>current&&!r.models.some(m=>m.id===current)?'':current);}}).catch(()=>{});return()=>{live=false;};},[agent,providerRevision]);
 function changeAgent(a){setAgent(a);setModel(getStored('wb-models',{})[a]||'');}
 function changeModel(m){if(m==='__custom'){setCustomModel(model);setModal('model');return;}setModel(m);const saved=getStored('wb-models',{});localStorage.setItem('wb-models',JSON.stringify({...saved,[agent]:m}));}
 const [connected,setConnected]=useState(false),[activity,setActivity]=useState({}),[connectionResult,setConnectionResult]=useState(null);
 const uploadScope=useRef(0),pendingUploads=useRef(new Map());
 const socket=useRef(null),listeners=useRef(new Set()),fileInput=useRef(null);
 const [attachments,setAttachments]=useState([]),[uploading,setUploading]=useState(0);
 const [selectedRefs,setSelectedRefs]=useState([]),[refMenu,setRefMenu]=useState(null),[dropActive,setDropActive]=useState(false);
 const flushers=useRef(new Map());
 const registerFlush=useCallback((id,fn,projectId)=>{flushers.current.set(id,{fn,projectId});return()=>flushers.current.delete(id)},[]);
 const flushEdits=async(pid=project?.id)=>{await Promise.all([...flushers.current.values()].filter(x=>x.projectId===pid).map(x=>x.fn()));};
 const session=state.sessions.find(s=>s.id===sessionId);
 const showOptimistic=optimistic&&(page==='New session'?optimistic.sessionId===null:
  page==='Session'&&optimistic.sessionId===sessionId&&
  !session?.messages.slice(optimistic.messageCount).some(message=>message.role==='user'&&message.text===optimistic.text));
 const inChat=page==='New session'||page==='Session';
 const sidebarShown=phone?mobileNav:left;
 const dockShown=page!=='Settings'&&right;
 useEffect(()=>{
  if(!navigator.userAgent.includes('GoodstuffAndroid'))return;
  window.goodstuffBack=()=>{
   if(refMenu){setRefMenu(null);return true;}
   if(fullscreenArtifact){setFullscreenArtifact(null);return true;}
   if(previewFile){setPreviewFile(null);return true;}
   if(modal){setModal('');return true;}
   if(menu||toolsOpen){setMenu(false);setToolsOpen(false);return true;}
   if(mobileDock){setMobileDock(false);return true;}
   if(mobileNav){setMobileNav(false);return true;}
   if(page==='Session'){go('New session');return true;}
   if(page!=='New session'){backToChat();return true;}
   return false;
  };
  return()=>{delete window.goodstuffBack;};
 });
 const chosenProjectId=page==='Session'?session?.projectId:projectId;
 const project=state.projects.find(item=>item.id===chosenProjectId)
  ??(page!=='Session'&&chosenProjectId==null?ordinaryProjects[0]:undefined);
 const currentScope=useRef(null);
 currentScope.current={projectId:project?.id??null,sessionId};
 const [branch,setBranch]=useState({projectId:null,name:null});
 useEffect(()=>{
  if(!project?.id)return;
  let live=true,loading=false;
  const update=async()=>{
   if(!live||loading||document.visibilityState==='hidden')return;
   loading=true;
   try{const value=await api('git/branch?project='+encodeURIComponent(project.id));if(live)setBranch({projectId:project.id,name:value.branch});}
   catch{if(live)setBranch({projectId:project.id,name:null});}
   finally{loading=false;}
  };
  void update();
  const timer=setInterval(update,phone?30000:5000);
  document.addEventListener('visibilitychange',update);
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',update);};
 },[project?.id,session?.status,phone]);
 const branchLabel=branch.projectId===project?.id?(branch.name||'No Git'):'…';
 const pendingCount=inboxCounts(state.inbox||[]).review;
 const fail=e=>{setError(e.message||String(e));setTimeout(()=>setError(''),6000);};
 const navigationRevision=useRef(0);
 const stateRevision=useRef(0);
 const pendingSessions=useRef(new Map());
 const refresh=useCallback(()=>{const revision=stateRevision.current;return api('state').then(s=>{if(revision!==stateRevision.current)return;setState({...s,sessions:reconcileSessions(s.sessions,pendingSessions.current)});setLocked(false);}).catch(e=>{if(e.message==='Access denied')setLocked(true);else setError(e.message);});},[]);
 useEffect(()=>{
  const code=new URLSearchParams(location.hash.slice(1)).get('pair');
  if(!code)return;
  window.history.replaceState(null,'',location.pathname+location.search);
  fetch('/api/mobile/pair/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,name:'Android phone'})})
   .then(async response=>{const result=await response.json();if(!response.ok)throw Error(result.error||'Pairing failed');await refresh();})
   .catch(failure=>{setLocked(true);setError(failure.message);});
 },[refresh]);
 const send=useCallback(m=>{if(socket.current?.readyState===1)socket.current.send(JSON.stringify(m));},[]);
 const subscribe=useCallback(fn=>{listeners.current.add(fn);return()=>listeners.current.delete(fn);},[]);
 const solo=useSoloDev(api,subscribe);
  useEffect(()=>{if(!solo.status.enabled){if(settingsSection==='Solo Dev Management')setSettingsSection('Profile');if(page==='Solo Dev')backToChat();}},[solo.status.enabled,page,settingsSection]);
  const researchRuns=useResearchRuns(api,subscribe);
 const researchRunning=researchRuns.filter(r=>r.status==='running').length;
 const sidebarTools=new Map(optionalSidebarTools.filter(([name])=>
  (name!=='Solo Dev'||solo.status.enabled)&&(name!=='Pair a phone'||window.workbenchDesktop)));
 function updateSidebarLayout(layout){
  setSidebarLayout(layout);
  localStorage.setItem(sidebarLayoutKey,JSON.stringify(layout));
 }
 function renderSidebarTool(name){
  const Icon=sidebarTools.get(name);
  if(!Icon)return null;
  return <button type="button" key={name} aria-current={name===page?'page':undefined} className={name===page?'nav-active':''} onClick={()=>{
   setToolsOpen(false);
   if(name==='Pair a phone')setModal('mobile-pair');
   else go(name);
  }}><Icon size={15}/>{name}
   {name==='Deep Research'&&researchRunning>0&&<span className="nav-count" aria-label={researchRunning+' research runs active'}>{researchRunning}</span>}
   {name==='Inbox'&&pendingCount>0&&<span className="nav-count">{pendingCount}</span>}
  </button>;
 }
 const [researchTarget,setResearchTarget]=useState(null);
 useEffect(()=>{
  refresh();let stopped=false,timer;
  function open(){if(stopped)return;const ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws');socket.current=ws;
   ws.onopen=()=>{setConnected(true);refresh();for(const fn of listeners.current)fn({type:'socket.open'});};
   ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='files.changed')window.dispatchEvent(new CustomEvent('workbench-files-changed',{detail:m.payload}));if(m.type==='browser.agent'){const t=m.payload;setTabs(old=>old.some(x=>x.id===t.id)?old.map(x=>x.id===t.id?{...x,...t}:x):[...old,t]);if(currentScope.current.sessionId===t.sessionId){setActive(t.id);setRight(true);setMobileDock(window.innerWidth<=900);}}if(m.type==='self.applied'){if(!import.meta.env.DEV){sessionStorage.setItem('wb-reload-page','Self edit');location.reload();}return;}if(m.type==='state'){stateRevision.current++;setState(old=>({...old,...m.payload,...(m.payload.sessions?{sessions:reconcileSessions(m.payload.sessions,pendingSessions.current)}:{})}));}if(m.type==='agent.output'){const {sessionId,messageIndex,message}=m.payload;setState(old=>({...old,sessions:old.sessions.map(s=>s.id!==sessionId?s:{...s,messages:s.messages.map((item,index)=>index===messageIndex?message:item)})}));}if(m.type==='connections')setState(old=>({...old,connections:m.payload}));if(m.type==='activity'||m.type==='runLog')setActivity(a=>({...a,[m.payload.sessionId]:[...(a[m.payload.sessionId]||[]),m.payload].slice(-100)}));for(const fn of listeners.current)fn(m);};
   ws.onclose=()=>{setConnected(false);if(!stopped){refresh();timer=setTimeout(open,2000);}};
  }open();return()=>{stopped=true;clearTimeout(timer);socket.current?.close();};
 },[refresh]);
 useEffect(()=>{if(projectId==null&&ordinaryProjects[0])setProjectId(ordinaryProjects[0].id);},[state.projects,projectId]);
 useEffect(()=>{if(connected&&projectId&&!state.projects.some(p=>p.id===projectId))setProjectId(null);},[connected,projectId,state.projects]);
 useEffect(()=>{if(connected)setTabs(current=>current.filter(tab=>!tab.projectId||state.projects.some(project=>project.id===tab.projectId)));},[connected,state.projects]);
 useEffect(()=>{if(connected&&sessionId&&!state.sessions.some(item=>item.id===sessionId)){setSessionId(null);if(page==='Session')setPage('New session');}},[connected,sessionId,state.sessions,page]);
 useEffect(()=>{
  const savedTabs=tabs.filter(tab=>!tab.projectPreview&&tab.type!=='custom-create');
  const savedActive=tabs.some(tab=>tab.id===active&&tab.projectPreview)?null:active;
  for(const [k,v] of Object.entries({project:projectId,left,right,width,tabs:savedTabs,active:savedActive}))localStorage.setItem('wb-'+k,JSON.stringify(v));
 },[projectId,left,right,width,tabs,active]);
 useEffect(()=>{
  if(!project)return;
  const valid=tabs.filter(t=>t.type!=='email'&&state.projects.some(p=>p.id===t.projectId)).map(t=>t.type==='pdf'?{...t,type:'files',title:'Files'}:t);
  const current=valid.filter(t=>t.projectId===project.id);
  if(!current.length){const t={id:uid(),type:'files',title:'Files',projectId:project.id,...(project.name==='Workbench Studio'&&project.description==='Starter workspace'?{file:'src/index.ts',expanded:{'':true,src:true}}:{})};setTabs([...valid,t]);setActive(t.id);}
  else{if(valid.length!==tabs.length||tabs.some(t=>t.type==='pdf'))setTabs(valid);if(!current.some(t=>t.id===active)&&!(state.customTabs||[]).some(t=>t.id===active&&t.projectId===project.id))setActive(current[0].id);}
 },[project?.id,state.projects.length]);
 useEffect(()=>{const key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setModal('palette');}if(e.key==='Escape'){setPreviewFile(null);setModal('');setMenu(false);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 function go(p){
  navigationRevision.current++;
  setPreviewFile(null);setMobileNav(false);setMobileDock(false);setPage(p);setMenu(false);setToolsOpen(false);
  if(p==='New session')setSessionId(null);
 }
 function backToChat(){
  if(sessionId&&!session){newSession();return;}
  setFull(false);
  go(session?'Session':'New session');
 }
 function resetComposer(){setSelectedLibrary([]);setConnectedContext([]);uploadScope.current++;setUploading(0);setDraft('');setSelectedSkills([]);setAttachments([]);setSelectedRefs([]);}
 function newSession(){window.workbenchDesktop?.stopSpeaking?.();window.speechSynthesis?.cancel();setFull(false);setMode('build');resetComposer();go('New session');}
 function selectSession(s){navigationRevision.current++;stateRevision.current++;if(!state.sessions.some(item=>item.id===s.id))pendingSessions.current.set(s.id,s);setState(old=>({...old,sessions:old.sessions.some(item=>item.id===s.id)?old.sessions:[s,...old.sessions]}));window.workbenchDesktop?.stopSpeaking?.();window.speechSynthesis?.cancel();setPreviewFile(null);if(s.projectId!==project?.id){setRight(false);setFull(false);setMobileDock(false);}const browser=tabs.findLast(t=>t.type==='browser'&&t.sessionId===s.id);if(browser){setActive(browser.id);setRight(true);setFull(false);setMobileDock(window.innerWidth<=900);}setMobileNav(false);setAgent(s.agent);setModel(s.model||'');setEffort(s.effort||'');setMode(s.mode||'build');setProjectId(s.projectId??'');setSessionId(s.id);setPage('Session');resetComposer();}
 const openCompletion=useRef(null);
 openCompletion.current=async target=>{
  if(target.kind==='research'){
   setResearchTarget({projectId:target.projectId,id:target.id,nonce:uid()});go('Deep Research');return;
  }
  const revision=navigationRevision.current;
  const item=state.sessions.find(session=>session.id===target.id)||(await api('state')).sessions.find(session=>session.id===target.id);
  if(revision!==navigationRevision.current)return;
  if(item)selectSession(item);else fail(Error('This conversation is no longer available.'));
 };
 useEffect(()=>{
  const desktop=window.workbenchDesktop;
  if(!desktop?.completionTarget)return;
  let mounted=true;
  async function receive(){try{const target=await desktop.completionTarget();if(mounted&&target)await openCompletion.current(target);}catch(error){if(mounted)fail(error);}}
  const off=desktop.onCompletionOpen(receive);void receive();
  return ()=>{mounted=false;off();};
 },[]);
 function addTab(type,options={}){const pid=options.projectId||project?.id;if(!pid&&type!=='council')return;const t={id:uid(),type,title:type==='custom-create'?'Add New':kinds.find(k=>k[0]===type)?.[1]||type,projectId:pid,...options};setTabs(ts=>[...ts,t]);setActive(t.id);setRight(true);setFull(false);setMobileDock(window.innerWidth<=900);setMenu(false);return t;}
 function openChatBrowser(url){
  const t={id:uid(),type:'browser',title:'Browser',projectId:project?.id??null,url};
  setTabs(ts=>[...ts,t]);setActive(t.id);setRight(true);setFull(false);setMobileDock(window.innerWidth<=900);
 }
 function openWorkspaceTool(type){
  const existing=tabs.find(tab=>tab.type===type&&tab.projectId===project?.id);
  if(existing)switchTab(existing);else addTab(type);
 }
 function openProjectPreview(projectId,url){
  const options={projectId,url,projectPreview:true,previewOrigin:new URL(url).origin,revision:uid(),title:'Project preview'};
  const tab=tabs.find(item=>item.type==='browser'&&item.projectId===projectId&&item.projectPreview);
  if(!tab){addTab('browser',options);return;}
  setTabs(current=>current.map(item=>item.id===tab.id?{...item,...options}:item));
  switchTab(tab);
 }
 function switchTab(t){if(t.projectId!==project?.id){newSession();setProjectId(t.projectId);}setActive(t.id);setRight(true);setFull(false);setMobileDock(window.innerWidth<=900);}
 function openProject(pid){if(pid!==project?.id)setRight(false);newSession();setProjectId(pid);}
 function showOverview(pid){setRight(false);setFull(false);setProjectId(pid);go('Project overview');}
 async function beginSelfEdit(){try{const p=await api('self/enable','POST',{});await refresh();openProject(p.id);setRight(false);setImageMode(false);}catch(e){fail(e);}}
 async function attachFile(r){
  if(/\.pdf$/i.test(r.path)){const d=await api('pdf/text?project='+encodeURIComponent(r.projectId)+'&path='+encodeURIComponent(r.path)+'&page=1&reference=1');return publishReference({projectId:r.projectId,kind:'pdf',title:r.path+' · page 1',locator:{path:r.path,page:1},text:d.text});}
  return publishReference({projectId:r.projectId,kind:'file',title:r.path,locator:{path:r.path}});
 }
 async function attachEmail(m){const t=await api('email/thread?id='+encodeURIComponent(m.threadId));return publishReference({projectId:project?.id,kind:'email',title:m.subject,locator:{threadId:m.threadId},text:t.messages.map(x=>'From: '+x.from+'\nSubject: '+x.subject+'\n'+x.text).join('\n\n---\n\n')});}
 function openFile(r){if(r.projectId!==project?.id)openProject(r.projectId);const kind=/\.ipynb$/i.test(r.path)?'artifacts':'files';addTab(kind,{projectId:r.projectId,file:r.path,range:r.range});}
 function ensureComposer(pid){if(pid!==project?.id||!['New session','Session'].includes(page)){newSession();setProjectId(pid||project?.id);}setFull(false);setMobileDock(false);}
 function attachReference(r){const full=(state.references||[]).find(x=>x.id===r.id)||r;const pid=full.projectId||project?.id;ensureComposer(pid);setSelectedRefs(old=>[...old.filter(x=>x.projectId===pid&&x.id!==full.id),{...full,projectId:pid}]);}
 async function publishReference(draft,attach=true){try{const r=draft.id?draft:await api('references','POST',{...draft,projectId:draft.projectId||project?.id});if(attach)attachReference(r);return r;}catch(e){fail(e);throw e;}}
 async function openReference(r){if(r.text===undefined&&(r.kind==='email'||!r.locator?.path&&r.kind!=='browser')){try{r=await api('references?project='+encodeURIComponent(r.projectId)+'&id='+encodeURIComponent(r.id));}catch(e){fail(e);return;}}const loc=r.locator||{};if(r.projectId!==project?.id)openProject(r.projectId);if(r.kind==='browser'){const t=tabs.find(t=>t.id===loc.tabId);if(t)switchTab(t);else addTab('browser',{projectId:r.projectId,url:loc.url});}else if(r.kind==='email'){setConnectionResult({name:r.title,data:r.text});setModal('connection-data');}else if(loc.path){addTab(r.kind==='diff'?'review':'files',{projectId:r.projectId,file:loc.path,range:loc.startLine?{startLine:loc.startLine,endLine:loc.endLine}:null,pdfPage:loc.page});}else{setConnectionResult({name:r.title,data:r.text});setModal('connection-data');}}
 function contextMenu(e,draft){e.preventDefault();e.stopPropagation();setRefMenu({x:e.clientX,y:e.clientY,draft});}
 const bus={publish:publishReference,attach:attachReference,open:openReference,menu:contextMenu,registerFlush};
 function openInboxItem(i){
  if(i.kind==='self-update'){go('Self edit');return;}
  if(i.key?.startsWith('research:')){setResearchTarget({projectId:i.projectId,id:i.runId,nonce:uid()});go('Deep Research');return;}
  if(i.projectId!==project?.id)openProject(i.projectId);
  if(i.path){addTab(i.kind==='diff'?'review':/\.ipynb$/i.test(i.path)?'artifacts':'files',{projectId:i.projectId,file:i.path,reviewId:i.id,referenceId:i.referenceIds?.[0]});return;}
  const r=(i.referenceIds||[]).map(id=>state.references?.find(x=>x.id===id)).find(Boolean);if(r&&r.kind!=='event'){openReference(r);return;}
  if(i.sessionId){const session=state.sessions.find(s=>s.id===i.sessionId);if(session){selectSession(session);return;}}
  addTab('activity',{projectId:i.projectId,reviewId:i.id,title:'Run result'});
 }
 async function replyInbox(i){ensureComposer(i.projectId);const r=await publishReference({projectId:i.projectId,kind:'event',title:i.title,locator:{inboxId:i.id,runId:i.runId},text:i.summary||i.title},false);setSelectedRefs(old=>[...old.filter(x=>x.projectId===i.projectId&&x.id!==r.id),r]);setDraft('Follow up on this review: ');}
 function receiveDrop(e){
  if(isFileDrag(e.dataTransfer)){e.preventDefault();setDropActive(false);void queueFiles(Array.from(e.dataTransfer.files));return;}
  if(!e.dataTransfer.types.includes(REF_MIME))return;e.preventDefault();setDropActive(false);try{const r=JSON.parse(e.dataTransfer.getData(REF_MIME));publishReference(r).catch(()=>{});}catch(err){fail(err)}
 }
 const paletteActions={newSession,go,openProject,selectSession,switchTab,addTab,attach:attachReference,openFile,attachFile,attachEmail,runSkill:async r=>{await flushEdits();const session=await api('sessions','POST',{projectId:r.projectId??project?.id,agent,prompt:'/'+r.name,model,mode:'plan'});selectSession(session);refresh()},skill:r=>{const pid=r.projectId??project?.id;ensureComposer(pid);addSkill(r.name,pid);},runJob:t=>api((t.type?'triggers':'schedules')+'/action','POST',{id:t.id,action:'run'}).then(()=>go('Inbox'))};
 useEffect(()=>window.workbenchDesktop?.onPalette?.(()=>setModal('palette')),[]);
 useEffect(()=>window.workbenchDesktop?.onBrowserError?.(message=>fail(Error(message))),[]);

 function closeTab(t){if(t.type==='browser')window.workbenchDesktop?.browserClose(t.id);if(t.type==='terminal'){if(!confirm('Close this terminal and stop its process?'))return;send({type:'terminal.close',id:t.id});}setTabs(ts=>{const n=ts.filter(x=>x.id!==t.id);if(active===t.id)setActive(n.at(-1)?.id||null);return n;});}
 function drag(e){e.preventDefault();const start=e.clientX,initial=width;const move=ev=>setWidth(Math.max(290,Math.min(window.innerWidth*0.72,initial+start-ev.clientX)));const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);}
 const visibleSkills=selectedSkills.filter(skill=>skill.projectId===project?.id);
 async function submit(){
  const sendNavigation=navigationRevision.current;
  messagesRef.current?.follow();
  if((!draft.trim()&&!visibleSkills.length)||busy||uploading||(page==='Session'&&session?.status==='running'))return;setBusy(true);
  if(imageMode){
   try{
    if(!draft.trim()||draft.trim().length>1000)throw Error('Enter an image description of up to 1,000 characters.');
    if(selectedLibrary.length||connectedContext.length||attachments.length||visibleSkills.length||selectedRefs.some(r=>r.projectId===project?.id))throw Error('Remove attachments, skills and references before generating an image.');
    await flushEdits();
    const result=await api('image-generation','POST',{sessionId:page==='Session'?session?.id:undefined,projectId:project?.id??null,prompt:draft,agent});
    if(sendNavigation!==navigationRevision.current)return;
    if(page!=='Session')selectSession(result);
    setDraft('');await refresh();
   }catch(e){fail(e);}finally{setBusy(false);}
   return;
  }
  let text=draft,selectedMode=mode;const command=text.match(/^\s*\/(plan|build)(?:\s+|$)/);if(command){selectedMode=command[1];text=text.slice(command[0].length);if(!text.trim()){setMode(selectedMode);setDraft('');setBusy(false);return;}}
  const refIds=selectedRefs.filter(r=>r.projectId===project?.id).map(r=>r.id);
  const prompt=[...visibleSkills.map(skill=>'/'+skill.name),text].filter(Boolean).join(' ');
  const originalDraft=draft;
  setOptimistic({sessionId:page==='Session'?session?.id??null:null,text:prompt,at:new Date().toISOString(),messageCount:session?.messages.length||0});
  setDraft('');
  try{await flushEdits();if(page==='Session'&&session){const result=await api('session/action','POST',{id:session.id,action:'send',prompt,model,mode:selectedMode,referenceIds:refIds,uploads:attachments,libraryIds:selectedLibrary.map(i=>i.id),attachments:connectedContext,effort:['codex','pi'].includes(agent)?effort:''});
    setState(old=>({...old,sessions:old.sessions.map(item=>item.id!==result.id?item:
     item.messages.slice(session.messages.length).some(message=>message.role==='user'&&message.text===prompt)?item:result)}));}
   else{const s=await api('sessions','POST',{projectId:project?.id??null,agent,prompt,model,mode:selectedMode,referenceIds:refIds,uploads:attachments,libraryIds:selectedLibrary.map(i=>i.id),attachments:connectedContext,effort:['codex','pi'].includes(agent)?effort:''});if(sendNavigation!==navigationRevision.current){await refresh();return;}selectSession(s);}
   setSelectedSkills([]);setAttachments([]);setSelectedRefs([]);setSelectedLibrary([]);setConnectedContext([]);setMode(selectedMode);void refresh();
  }catch(e){if(sendNavigation===navigationRevision.current)setDraft(current=>current||originalDraft);fail(e);}
  finally{setOptimistic(null);setBusy(false);}
 }
 async function attach(event){
  const input=event.currentTarget, files=Array.from(input.files||[]);
  input.value='';
  await queueFiles(files);
 }
 async function queueFiles(files){
  const scope=uploadScope.current;
  if(!files.length)return;
  const unsupported=files.find(file=>!supportedUpload(file.name));
  if(unsupported){fail(Error('Unsupported attachment: '+unsupported.name));return;}
  const pending=pendingUploads.current.get(scope)||{count:0,size:0},size=files.reduce((n,f)=>n+f.size,0);
  if(files.length+attachments.length+pending.count>12||size+pending.size+attachments.reduce((n,f)=>n+f.size,0)>2_500_000){
   fail(Error('Attach up to 12 files totaling 2.5 MB'));return;
  }
  pending.count+=files.length;pending.size+=size;pendingUploads.current.set(scope,pending);setUploading(n=>n+1);
  try{
   const uploads=await readUploads(files);
   if(scope===uploadScope.current)setAttachments(current=>[...current,...uploads]);
  }catch(error){if(scope===uploadScope.current)fail(error);}
  finally{pending.count-=files.length;pending.size-=size;if(!pending.count)pendingUploads.current.delete(scope);
   if(scope===uploadScope.current)setUploading(n=>Math.max(0,n-1));}
 }
 const side=state.sessions.filter(s=>!search||s.title.toLowerCase().includes(search.toLowerCase()));
 const customRecords=(state.customTabs||[]).filter(t=>t.projectId===project?.id);
 const customViews=customRecords.map(t=>({id:t.id,type:'custom',title:t.name,projectId:t.projectId,custom:t}));
 const visibleTabs=[...tabs.filter(t=>(t.projectId??null)===(project?.id??null)&&(t.type==='custom-create'||kinds.some(([kind])=>kind===t.type))&&(project||['browser','council'].includes(t.type))),...customViews];
 function mergeCustom(record){setState(old=>({...old,customTabs:[...(old.customTabs||[]).filter(t=>t.id!==record.id),record]}));return record;}
 async function createCustom(options){
  const record=await api('custom-tabs','POST',{projectId:project.id,...options});
  mergeCustom(record);setTabs(old=>old.filter(t=>t.type!=='custom-create'||t.projectId!==project.id));setActive(record.id);
 }
 async function updateCustom(record,operations){return mergeCustom(await api('custom-tabs','PATCH',{projectId:record.projectId,id:record.id,revision:record.revision,payload:{operations}}));}
 async function refreshCustom(){const records=await api('custom-tabs?project='+encodeURIComponent(project.id));setState(old=>({...old,customTabs:[...(old.customTabs||[]).filter(t=>t.projectId!==project.id),...records]}));return records;}
 async function deleteCustom(record){
  if(!confirm('Delete '+record.name+' permanently?'))return;
  try{await api('custom-tabs','DELETE',{projectId:record.projectId,id:record.id,revision:record.revision});setState(old=>({...old,customTabs:(old.customTabs||[]).filter(t=>t.id!==record.id)}));if(active===record.id)setActive(tabs.find(t=>t.projectId===record.projectId)?.id||null);}
  catch(e){fail(e);await refreshCustom().catch(()=>{});}
 }
 const pinnedTabs=visibleTabs.filter(t=>t.pinned&&t.id!==active&&!phone&&t.type!=='browser');
 const activeTab=visibleTabs.find(t=>t.id===active);
 useEffect(()=>{if(connected&&project&&active&&!visibleTabs.some(t=>t.id===active)&&visibleTabs.length)setActive(visibleTabs[0].id);},[connected,project?.id,active,visibleTabs.map(t=>t.id).join(',')]);
 const pinActive=()=>{if(activeTab&&activeTab.type!=='browser'&&activeTab.type!=='terminal')setTabs(ts=>ts.map(t=>t.id===active?{...t,pinned:!t.pinned}:t));};
 const compact=()=>{setRight(false);setFull(false);setMobileDock(false);};
 const sidebarProject=(p,group='projects')=>{
  const key=group+':'+p.id,expanded=!!expandedProjects[key],sessions=projectSidebarSessions(state.sessions,p);
  return <div key={p.id}><div className="project-sidebar-row">
   <button className={'project-row '+(project?.id===p.id?'current':'')} aria-expanded={sessions.length?expanded:undefined} onClick={()=>{
    if(project?.id!==p.id||!['New session','Session'].includes(page)){newSession();setProjectId(p.id);}
    if(sessions.length)setExpandedProjects(old=>({...old,[key]:!old[key]}));
   }}><ProjectIcon project={p}/><span>{p.name}</span>{!!sessions.length&&(expanded?<ChevronDown size={13}/>:<ChevronRight size={13}/>)}</button>
   <button type="button" className={'project-pin '+(p.pinned?'is-pinned':'')} aria-label={(p.pinned?'Unpin ':'Pin ')+p.name} aria-pressed={!!p.pinned} title={p.pinned?'Unpin project':'Pin project'} onClick={()=>pinProject(p)}>{p.pinned?<PinOff size={13}/>:<Pin size={13}/>}</button>
  </div>
  {expanded&&sessions.map(s=><div className="side-session-item" key={s.id}><button className={'side-session '+(sessionId===s.id?'current':'')} onClick={()=>selectSession(s)}>{p.pinned?<Pin size={14}/>:<MessageSquare size={14}/>}<span>{s.title}</span>{s.status==='running'&&<span className="sidebar-running" role="status" aria-label="Agent running" title="Agent running"><AgentSpinner/></span>}</button><IconButton icon={Trash2} label={'Delete session '+s.title} disabled={s.status==='running'} onClick={()=>deleteSession(s)}/></div>)}
  </div>;
 };
 if(locked&&window.GoodstuffDevice)return <div className="login-screen"><div><h1>Phone disconnected</h1><p className="sub">Pair this phone again from the laptop to open its workspace.</p><button className="primary" onClick={()=>window.GoodstuffDevice.openLocal()}>Open local chats</button>{error&&<p role="alert">{error}</p>}</div></div>;
 if(locked)return <div className="login-screen"><form onSubmit={async e=>{e.preventDefault();try{await api('login','POST',{token});setToken('');await refresh();}catch(err){fail(err);}}}><h1>Connect to Workbench</h1><p className="sub">Enter the access token configured on your host.</p><input type="password" autoComplete="current-password" required value={token} onChange={e=>setToken(e.target.value)} placeholder="Access token"/><button className="primary">Connect</button>{error&&<p role="alert">{error}</p>}</form></div>;
 return <ReferenceContext.Provider value={bus}>{window.workbenchDesktop?.customTitleBar&&<div className="window-titlebar"><WorkbenchMark size={16}/><span>Goodstuff-Work</span></div>}<div className={'app '+(left?'left-open':'left-closed')+(dockShown&&(project||['browser','council'].includes(activeTab?.type))?' right-open':' right-closed')+(full&&dockShown&&inChat&&project?' full-panel':'')+(mobileNav?' mobile-sidebar':'')+(mobileDock&&dockShown?' mobile-dock':'')} style={{'--dock-width':width+'px'}}>
  {mobileNav&&<button type="button" className="mobile-sidebar-backdrop" aria-label="Close sidebar" onClick={()=>setMobileNav(false)}/>}
  {left&&<aside className="sidebar">
   <div className="brand"><div className="brand-mark"><WorkbenchMark size={24}/></div><strong>Goodstuff-Work</strong><span className="spacer"/><IconButton icon={PanelLeftClose} label="Collapse sidebar" panelToggle onClick={()=>{if(!phone)setLeft(false);setMobileNav(false);}}/></div>
   <button className="new-session" onClick={newSession}><Plus size={16}/> New Session</button>
   <nav className="nav" aria-label="Workspace navigation">
    <button aria-current={page==='Projects'?'page':undefined} className={page==='Projects'?'nav-active':''} onClick={()=>go('Projects')}><FolderClosed size={15}/>Projects</button>
   </nav>
   <div className="side-scroll">
    <nav className="nav sidebar-tools" aria-label="Sidebar tools">
     {sidebarLayout.sidebar.map(renderSidebarTool)}
    </nav>
    <div className="section-label"><button className="sidebar-section-toggle" aria-expanded={sidebarSections.pinned} aria-controls="sidebar-pinned" onClick={()=>toggleSidebarSection('pinned')}>{sidebarSections.pinned?<ChevronDown size={12}/>:<ChevronRight size={12}/>}Pinned</button></div>
    <div id="sidebar-pinned" hidden={!sidebarSections.pinned}>{pinnedProjects.map(p=>sidebarProject(p,'pinned'))}{!pinnedProjects.length&&<p className="side-note">No pinned projects</p>}</div>
    <div className="section-label"><button className="sidebar-section-toggle" aria-expanded={sidebarSections.projects} aria-controls="sidebar-projects" onClick={()=>toggleSidebarSection('projects')} >{sidebarSections.projects?<ChevronDown size={12}/>:<ChevronRight size={12}/>}Projects</button><IconButton icon={Plus} label="Create project" onClick={()=>setModal('project')}/></div>
    <div id="sidebar-projects" hidden={!sidebarSections.projects}>{orderedProjects.map(p=>sidebarProject(p))}
    {!state.projects.length&&<p className="side-note">No projects yet</p>}</div>
    <div className="section-label"><button className="sidebar-section-toggle" aria-expanded={sidebarSections.recent} aria-controls="sidebar-recent" onClick={()=>toggleSidebarSection('recent')}>{sidebarSections.recent?<ChevronDown size={12}/>:<ChevronRight size={12}/>}Recent sessions</button></div>
    <div id="sidebar-recent" hidden={!sidebarSections.recent}>
     {recentSessions.slice(0,15).map(item=><div className="side-session-item recent-chat" key={item.id}>
      <button className={'side-session '+(sessionId===item.id?'current':'')} onClick={()=>selectSession(item)} title={item.title}><MessageSquare size={13}/><span>{item.title}</span>{item.status==='running'&&<span className="sidebar-running" role="status" aria-label="Agent running" title="Agent running"><AgentSpinner/></span>}</button>
      <small className="recent-age">{time(item.updated||item.created)}</small><IconButton icon={Trash2} label={'Delete recent chat '+item.title} disabled={item.status==='running'} onClick={()=>deleteSession(item)}/>
     </div>)}
     {!state.sessions.length&&<p className="side-note">No chats yet</p>}
    </div>
   </div><div className="side-footer"><div className="workspace-tools">
    <button type="button" className="tools-trigger" aria-expanded={toolsOpen} aria-controls="workspace-tool-menu" onClick={()=>setToolsOpen(value=>!value)}>
     <Layers size={15}/><span>Workspace tools</span>{toolsOpen?<ChevronDown size={12}/>:<ChevronRight size={12}/>}
    </button>
    {toolsOpen&&<nav id="workspace-tool-menu" className="workspace-tool-menu" aria-label="Workspace tools">
     <button type="button" onClick={()=>setModal('customize-sidebar')}><SlidersHorizontal size={15}/>Customize sidebar</button>
     {sidebarLayout.workspace.map(renderSidebarTool)}
    </nav>}
   </div><button aria-label="Open settings" className="profile-row" onClick={()=>go('Settings')}><Avatar photo={profilePhoto}/><span>{profile}</span><i title={connected?'Runtime connected':'Runtime disconnected'} className={'dot '+(connected?'ok':'')}/><Settings size={15}/></button></div>
  </aside>}
  <main className="main">
   <header className="topbar">
    <IconButton icon={sidebarShown?PanelLeftClose:PanelLeftOpen} label={sidebarShown?'Collapse sidebar':'Expand sidebar'} panelToggle onClick={()=>{if(phone){setLeft(true);setMobileNav(value=>!value);}else setLeft(!left);}}/>
    {!inChat&&<button type="button" className="secondary back-to-chat" onClick={backToChat}><ArrowLeft size={16} aria-hidden="true"/>Back to chat</button>}
    {!left&&inChat&&<IconButton icon={Plus} label="New session" onClick={newSession}/>}
    <div className="thread-heading"><span className="crumb" title={session?.title}>{page==='Session'?session?.title||'Session':page}</span>{session?.status==='running'&&page==='Session'&&<span title="Agent running" aria-label="Agent running"><AgentSpinner/></span>}</div>
    <span className="spacer"/>
    {project&&['New session','Session'].includes(page)&&<div className="thread-tools">
     <IconButton icon={Folder} label="Open Files" active={right&&activeTab?.type==='files'} onClick={()=>openWorkspaceTool('files')}/>
    </div>}
    <IconButton icon={Search} label="Search workspace" onClick={()=>setModal('palette')}/>
    {page!=='Settings'&&!project&&<IconButton icon={MessageSquare} label="Open Council" onClick={()=>openWorkspaceTool('council')}/>}
    {page!=='Settings'&&project&&(!right||phone)&&<IconButton icon={PanelRightOpen} label="Open workspace panel" panelToggle onClick={()=>{setRight(true);setMobileDock(phone);}}/>}
    {page!=='Settings'&&(!left||phone)&&<button className="top-avatar" aria-label="User settings" onClick={()=>go('Settings')}><Avatar photo={profilePhoto}/></button>}
   </header>
   <div className="content">
    {page==='Home'&&<div className="page-pad">
     <div className="page-heading"><div><div className="eyebrow">WORKSPACE</div><h1>Workspace overview</h1><p className="sub">Your projects, sessions and automations in one place.</p></div><button className="primary" onClick={newSession}><Plus size={16}/> New session</button></div>
     <div className="metrics">{[['Projects',state.projects.length,Folder],['Sessions',state.sessions.length,MessageSquare],['Running',state.sessions.filter(s=>s.status==='running').length,Activity],['Scheduled',state.schedules.filter(s=>s.enabled).length,Clock]].map(([n,v,I])=><div key={n}><I size={18}/><span><b>{v}</b><small>{n}</small></span></div>)}</div>
     <div className="section-heading"><h2>Recent sessions</h2><button className="text-btn" onClick={()=>go('Projects')}>View projects <ArrowRight size={14}/></button></div>
     {state.sessions.length?<SessionList sessions={recentSessions.slice(0,8)} state={state} select={selectSession} remove={deleteSession}/>:<div className="empty-row"><MessageSquare size={20}/><div><b>No sessions yet</b><p>Start a conversation with an agent in your project.</p></div><button className="secondary" onClick={newSession}>Start session</button></div>}
     <div className="section-heading spaced"><h2>Upcoming automations</h2><button className="text-btn" onClick={()=>go('Automations')}>Manage <ArrowRight size={14}/></button></div>
     {state.schedules.filter(s=>s.enabled).length?<div className="rows">{state.schedules.filter(s=>s.enabled).map(s=><div className="row" key={s.id}><Clock size={16}/><b>{s.name}</b><span className="spacer"/>{new Date(s.nextRun).toLocaleString()}</div>)}</div>:<div className="empty-row"><CalendarClock size={20}/><div><b>No scheduled tasks</b><p>Set up a recurring task for an agent.</p></div><button className="secondary" onClick={()=>setModal('schedule')}>Create task</button></div>}
    </div>}
    {(page==='New session'||page==='Session')&&<div className={'chat-page '+(page==='New session'?'fresh':'')}>
     {page==='New session'?<div className="session-intro">
      <span className="mobile-chat-mark"><img src="/brand-mark.svg" width="42" height="42" alt=""/></span>
      <h1>What are we working on?</h1>
      {showOptimistic&&<article className="message user" role="status"><div className="user-message-bubble"><MessageMarkdown text={optimistic.text} user/></div><small>Sending…</small></article>}
     </div>:<ChatHistory key={sessionId} ref={messagesRef} sessionKey={sessionId} positions={scrollPositions}>
      {session?.messages.map((message,index)=><article className={'message '+message.role} key={index}
       {...(message.role==='user'?{'data-chat-turn':true,'data-chat-label':message.text?.slice(0,100)}:{})}>
       {message.role!=='user'&&<div className="message-meta"><small>{message.role==='system'?'System':message.imageGeneration?'Pollinations':state.agents.find(item=>item.id===session.agent)?.name||'Agent'}</small><MessageTime at={message.at}/></div>}
       <div className={message.role==='user'?'user-message-bubble':'message-body'}>
       <MessageClamp forceOpen={message.role!=='user'||message.events?.some(event=>event.permissionId&&event.status==='running')}>
         {message.role==='user'?<MessageMarkdown text={message.text} user/>:message.parts?.length ? groupActivityParts(message.parts,message.events||[]).map((part,partIndex,groups)=>part.type==='text'
          ? <StreamingText key={part.id} text={part.text} streaming={session.status==='running'&&index===session.messages.length-1&&partIndex===groups.length-1}>{text=><MessageMarkdown text={text} onOpenBrowser={openChatBrowser}/>}</StreamingText>
          : <AgentActivity key={part.id} events={part.events} streaming={session.status==='running'&&index===session.messages.length-1} followedByText={groups.slice(partIndex+1).some(group=>group.type==='text'&&group.text?.trim())} onPermission={async(permissionId,decision)=>{try{await api('session/action','POST',{id:session.id,action:'permission',permissionId,decision});}catch(e){fail(e);}}}/>)
          : <><AgentActivity events={message.events}/>{message.text&&<StreamingText text={message.text} streaming={session.status==='running'&&index===session.messages.length-1}>{text=><MessageMarkdown text={text} onOpenBrowser={openChatBrowser}/>}</StreamingText>}</>}
       </MessageClamp>
       {message.role==='user'&&<MessageTime at={message.at}/>}
       {message.imageGeneration?.warning&&<p className="image-save-warning" role="status">{message.imageGeneration.warning}</p>}
       {['failed','cancelled'].includes(message.imageGeneration?.status)&&<button className="image-retry" onClick={()=>{if(draft.trim()&&!confirm('Replace the current draft with this image prompt?'))return;setDraft(message.imageGeneration.prompt);setImageMode(true);composerRef.current?.focus();}}>Use prompt again</button>}
       {message.skillChange&&<SkillProposal key={message.skillChange.id} proposal={message.skillChange} sessionId={session.id} api={api} refresh={refresh} fail={fail}/>}
         <GeneratedChatImages sessionId={session.id} files={message.files||[]} onOpen={file=>setPreviewFile({...file,sessionId:session.id})}/>
         <ChatFileCards sessionId={session.id} files={[...(message.files||[]),...(message.attachments||[]).map(file=>({...file,format:'legacy'})),...(message.expiredAttachments||[]).map(name=>({name,expired:true}))]} onOpen={file=>setPreviewFile({...file,sessionId:session.id})}/>
       {message.referenceIds?.length>0&&<div className="reference-strip">{message.referenceIds.map(id=>state.references?.find(item=>item.id===id)).filter(Boolean).map(reference=><ReferenceChip key={reference.id} reference={reference}/>)}</div>}
       </div>
       {!(message.role==='assistant'&&session.status==='running'&&index===session.messages.length-1)&&<MessageActions message={message} title={session.title} fail={fail}/>}
      </article>)}
      {showOptimistic&&<article className="message user" data-chat-turn data-chat-label={optimistic.text.slice(0,100)}><div className="user-message-bubble"><MessageMarkdown text={optimistic.text} user/></div><small role="status">Sending…</small></article>}
      {session?.status==='running'&&<div className="agent-running" role="status"><AgentSpinner/>{session.imageGenerating?'Generating image…':'Agent is running…'}</div>}
     </ChatHistory>}
     {project?.kind==='self'&&<div className="self-session-notice"><Code2 size={15}/><span>Editing the Workbench interface. Changes require review before activation.</span><button type="button" className="secondary" onClick={()=>go('Self edit')}>Review interface</button></div>}
     {page==='New session'&&<div className="quick-actions" role="group" aria-label="Quick actions">
      {quickActions.map(({label,icon:Icon,prompt})=><button key={label} type="button" onClick={()=>composerRef.current?.insert(prompt)}><Icon size={15} aria-hidden="true"/>{label}</button>)}
     </div>}
     <div className="composer-wrap"><div className={'composer '+(dropActive?'drop-active ':'')+(imageMode?'image-mode':'')} onDragOver={e=>{if(isFileDrag(e.dataTransfer)||e.dataTransfer.types.includes(REF_MIME)){e.preventDefault();setDropActive(true);}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))setDropActive(false)}} onDrop={receiveDrop}>
      {page==='New session'&&<div className="composer-project-row"><ComposerProjectSelector projects={project?.kind==='self'?state.projects:ordinaryProjects} value={project?.id??''} onChange={id=>{uploadScope.current++;setUploading(0);setRight(false);setFull(false);setMobileDock(false);setAttachments([]);setSelectedRefs([]);setSelectedLibrary([]);setConnectedContext([]);setProjectId(id);}} onCreate={()=>setModal('project')}/></div>}
      {selectedRefs.some(r=>r.projectId===project?.id)&&<div className="reference-strip">{selectedRefs.filter(r=>r.projectId===project?.id).map(r=><ReferenceChip key={r.id} reference={r} remove={()=>setSelectedRefs(rs=>rs.filter(x=>x.id!==r.id))}/>)}</div>}{visibleSkills.length>0&&<div className="skill-strip">{visibleSkills.map(skill=><button key={skill.name} type="button" aria-label={'Remove skill '+skill.name} onClick={()=>setSelectedSkills(current=>current.filter(item=>item!==skill))}><span>/{skill.name}</span><X size={13}/></button>)}</div>}<ComposerInput onSkill={name=>addSkill(name,project?.id)} ref={composerRef} value={draft} onChange={setDraft} projectId={project?.id} placeholder={imageMode?'Describe the image you want to generate…':'Ask '+(state.agents.find(a=>a.id===agent)?.name||'Codex')+' to do anything...'} api={api} onMode={setMode} submit={submit} onReference={r=>r.kind==='pdf-file'?attachFile({projectId:project.id,path:r.path}).catch(fail):attachReference(r)}/>
      {(!!selectedLibrary.length||!!connectedContext.length)&&<div className="attachment-list">{selectedLibrary.map(item=><button type="button" key={item.id} onClick={()=>setSelectedLibrary(old=>old.filter(i=>i.id!==item.id))}>{item.title} ×</button>)}{connectedContext.map((item,i)=><button type="button" key={i} onClick={()=>setConnectedContext(old=>old.filter((_,j)=>j!==i))}>{item.name} ×</button>)}</div>}
      {attachments.length>0&&<div className="attachment-list">{attachments.map((a,i)=><button key={i} onClick={()=>setAttachments(x=>x.filter((_,j)=>i!==j))}>{a.name} ×</button>)}</div>}
      {imageMode&&<div className="image-mode-hint">Image mode · Prompts are sent to Pollinations</div>}
      <div className="compose-tools">
       <div className="composer-context">
        <ComposerAddMenu api={api} projectId={project?.id} connections={state.connections} onFiles={()=>fileInput.current?.click()} onProjects={()=>go('Projects')} onImages={()=>setImageMode(v=>!v)} onSkill={name=>addSkill(name,project?.id)} onLibrary={item=>{if(item.kind==='prompts')composerRef.current?.insert(item.content);else setSelectedLibrary(old=>old.some(i=>i.id===item.id)?old:[...old,item]);}} onContext={item=>setConnectedContext(old=>[...old,item])}/>
        <MobileAttachMenu connections={state.connections} onFiles={files=>void queueFiles(files)} onError={fail} onProject={()=>go('Projects')} onConnections={()=>go('Connections')} onImages={()=>setImageMode(v=>!v)} loadItems={async view=>view.kind==='skills'?(await api('composer/context?project='+encodeURIComponent(project?.id||''))).skills:view.kind==='connection'?(await api('connections/browse','POST',{id:view.id,query:'',cursor:''})).items:api('library?kind='+view.id)} onSelect={async(view,item)=>{if(view.kind==='skills')addSkill(item.name,project?.id);else if(view.kind==='connection'){const detail=await api('connections/item','POST',{id:view.id,itemId:item.id});setConnectedContext(old=>[...old,{name:detail.title||item.title,text:detail.text}]);}else{const detail=await api('library/item?id='+encodeURIComponent(item.id));if(detail.kind==='prompts')composerRef.current?.insert(detail.content);else setSelectedLibrary(old=>old.some(i=>i.id===detail.id)?old:[...old,detail]);}}}/>
        <input hidden type="file" multiple accept={attachmentTypes} ref={fileInput} onChange={attach}/>
        <button type="button" className={"icon-btn image-mode-toggle "+(imageMode?"selected":"")} aria-label="Generate images" aria-pressed={imageMode} title="Generate images with Pollinations" onClick={()=>{setImageMode(!imageMode);composerRef.current?.focus();}}><ImageIcon size={17}/></button>

         <ModelSelector effort={effort} onEffort={changeEffort} agent={agent} agents={state.agents} model={model} models={agent==='pi'?models:modelPreferences[agent] ?? models} changeAgent={changeAgent} changeModel={changeModel} canChangeAgent={page==='New session'} onConfigure={()=>{setSettingsSection('Providers');go('Settings');}}/>
       </div>
       <div className="composer-settings">
        <Picker label="Mode" icon={<ListChecks size={14}/>} value={mode} options={[{value:'plan',label:'Plan',detail:'Read-only planning'},{value:'build',label:'Auto-edit',detail:'Build with agent permissions'}]} onChange={setMode}/>
       {session?.status==='running'&&page==='Session'?<button className="send-btn stop-btn" aria-label={session?.imageGenerating?"Stop image generation":"Stop agent"} title={session?.imageGenerating?"Stop image generation":"Stop agent"} onClick={()=>api('session/action','POST',{id:session.id,action:'stop'}).catch(fail)}><Square size={15} fill="currentColor"/></button>:<button className="send-btn" disabled={(!draft.trim()&&!visibleSkills.length)||busy||!!uploading} onClick={submit} aria-label={imageMode?"Generate image":"Send message"} title={imageMode?"Generate image (Enter)":"Send (Enter)"}><ArrowUp size={19} strokeWidth={2.2}/></button>}
       </div>
      </div></div>
      <div className="composer-hint"><div className="composer-shortcuts"><button title="Insert skill command" aria-label="Insert skill command" onClick={()=>composerRef.current?.insert('/')}>/</button><button title="Insert file reference" aria-label="Insert file reference" onClick={()=>composerRef.current?.insert('@')}>@</button></div><span className="spacer"/>{project&&<span className="composer-branch" title={project.path}><GitBranch size={12}/>{branchLabel}</span>}</div>
      <a className="composer-credit" href="https://goodstuffdesigns.co.za/" target="_blank" rel="noopener noreferrer">Powered By Goodstuff Designs</a>
     </div>
    </div>}
    {page==='Self edit'&&<SelfEditPanel api={api} state={state} begin={beginSelfEdit} fail={fail} flushEdits={()=>flushEdits(state.selfEdit?.projectId)}/>}
    {page==='Deep Research'&&<DeepResearchWorkspace key={researchTarget?.nonce||'research'} projects={state.projects} api={api} runs={researchRuns} target={researchTarget}/>}
    {page==='Library'&&<LibraryWorkspace api={api}/>}
    {page==='Solo Dev'&&solo.status.enabled&&<SoloDevWorkspace api={api} mutate={solo.mutate} revision={solo.status.revision} projects={state.projects}/>}
    {page==='Custom Agents'&&<CustomAgentsWorkspace api={api} projects={state.projects} projectId={project?.id} fail={fail} onRun={async(customAgentId,prompt,pid)=>{await flushEdits();const s=await api('sessions','POST',{customAgentId,prompt,projectId:pid||null});selectSession(s);await refresh();}}/>}
    {page==='Inbox'&&<InboxView state={state} api={api} projectId={project?.id} openItem={openInboxItem} reply={i=>replyInbox(i).catch(fail)} fail={fail}/>}
    {page==='Projects'&&<div className="page-pad projects-page"><div className="page-heading"><div><h1>Projects</h1><p className="sub">Manage local workspaces and their sessions.</p></div><button className="primary" onClick={()=>setModal('project')}><Plus size={16}/> New project</button></div><div className="rows">{ordinaryProjects.map(p=><div className="project-card" key={p.id}><ProjectIcon project={p} size={20}/><div className="project-list-description"><b>{p.name}</b><p title={p.path}>{p.path}</p>{p.description&&<p>{p.description}</p>}</div><div className="project-list-actions"><button className="secondary" aria-label={'Overview for '+p.name} onClick={()=>showOverview(p.id)}>Overview</button><button className="secondary" onClick={()=>{setProjectId(p.id);newSession();}}>New session</button><IconButton icon={FileCode} label={'Edit '+p.name} onClick={()=>{setEditingProject(p);setModal('edit-project');}}/><IconButton icon={FolderClosed} label={'Archive '+p.name} disabled={p.kind==='self'} onClick={()=>archiveProject(p)}/><IconButton icon={Trash2} label={'Delete '+p.name} disabled={p.kind==='self'} onClick={()=>deleteProject(p)}/></div></div>)}</div><div className="section-heading spaced"><h2>All sessions</h2></div><SessionList sessions={recentSessions} state={state} select={selectSession} remove={deleteSession}/></div>}
    {page==='Archived'&&<ArchivedProjects projects={state.archivedProjects||[]} api={api} onRestore={refresh} fail={fail}/>}
    {page==='Project overview'&&(project?<ProjectOverview key={project.id} project={project} sessions={state.sessions.filter(item=>item.projectId===project.id)} api={api} onBack={()=>go('Projects')} onNewSession={newSession} onOpenFile={path=>openFile({projectId:project.id,path})} onSelectSession={selectSession} onViewFiles={()=>addTab('files',{projectId:project.id})} onEdit={()=>{setEditingProject(project);setModal('edit-project');}} onArchive={()=>archiveProject(project)} onDelete={()=>deleteProject(project)} onProjectChanged={refresh}/>:<div className="page-pad"><button type="button" className="secondary" onClick={()=>go('Projects')}>All projects</button><p className="sub">Project unavailable.</p></div>)}
    {page==='GitHub'&&<GitHubPage projects={state.projects} projectId={project?.id??state.projects[0]?.id} onProject={setProjectId} api={api} refresh={refresh} fail={fail} onAssist={githubAssist}/>}
    {page==='Agents'&&<div className="page-pad"><div className="page-heading"><div><h1>Agents</h1><p className="sub">Runtimes detected on this computer.</p></div><button className="secondary" onClick={async()=>{try{await api('agents/refresh','POST',{});await refresh();}catch(e){fail(e);}}}><RefreshCw size={15}/> Refresh</button></div><div className="rows">{state.agents.map(a=><div className="project-card" key={a.id}><Layers size={20}/><div><b>{a.name}</b><p>{a.executable||a.cmd+' not found on PATH'}</p></div><span className="spacer"/><span className="badge"><i className={'dot '+(a.installed?'ok':'')}/>{a.installed?'Installed':'Not installed'}</span></div>)}</div></div>}
    {page==='Automations'&&<div className="page-pad"><div className="page-heading"><div><h1>Automations</h1><p className="sub">Run skills in the background from scheduled or incoming events.</p></div><button className="secondary" onClick={()=>{setSuggestion(null);setModal('schedule');}}><Plus size={16}/> Simple schedule</button></div><DailyAutomationIdeas state={state} projectId={project?.id} onChoose={idea=>{setSuggestion(idea);setModal('schedule');}}/><TriggerPanel state={state} api={api} projectId={project?.id} modal={setModal} openInbox={()=>go('Inbox')} fail={fail}/><div className="section-heading spaced"><h2>Simple schedules</h2></div><div className="rows">{state.schedules.map(s=><div className="project-card" key={s.id}><Clock size={18}/><div><b>{s.name}</b><p>{s.frequency} · {s.enabled?new Date(s.nextRun).toLocaleString():'Paused'}</p></div><span className="spacer"/>{[['run',Play],['toggle',s.enabled?Pause:Play],['delete',Trash2]].map(([a,I])=><IconButton key={a} icon={I} label={a} onClick={()=>{if(a==='delete'&&!confirm('Delete task?'))return;api('schedules/action','POST',{id:s.id,action:a}).then(refresh).catch(fail);}}/>)}</div>)}</div>{!state.schedules.length&&<p className="sub">No tasks have been scheduled.</p>}</div>}
    {page==='Connections'&&<ConnectionsPanel connections={state.connections||[]} api={api} refresh={refresh}/>}
    {page==='Settings'&&<div className="page-pad settings-page"><h1>Settings</h1>
      <div className="settings-layout"><nav aria-label="Settings sections">{[['Profile',Settings],...(solo.status.enabled?[['Solo Dev Management',FileText]]:[]),['Appearance',SlidersHorizontal],...(window.workbenchDesktop?.desktopSettings?[['Desktop',Monitor]]:[]),['Backup',Download],['Providers',Cpu],['MCP Servers',Cable],['Skills',BookOpen],['Browser',Globe],['Runtime',Activity],['Help',BookOpen],['Info',Shield]].map(([section,Icon])=><button key={section} aria-current={settingsSection===section?'page':undefined} onClick={()=>setSettingsSection(section)}><Icon size={15}/>{section}</button>)}</nav>
     <div className="settings-content">
      {settingsSection==='Profile'&&<section><h2>Account and access</h2><button className="secondary" onClick={()=>window.dispatchEvent(new Event('work-account-open'))}>Manage account</button></section>}
      {settingsSection==='Profile'&&<section><h2>Profile</h2><ProfilePhoto photo={profilePhoto} onPhoto={updateProfilePhoto} fail={fail}/><label>Display name<input value={profile} maxLength={60} onChange={e=>{setProfile(e.target.value);localStorage.setItem('wb-profile',JSON.stringify(e.target.value));}}/></label><label className="solo-toggle"><input type="checkbox" checked={solo.status.enabled} onChange={e=>{solo.mutate('toggle',{enabled:e.target.checked}).catch(fail);}}/>Solo Dev Channel</label>{solo.error&&<p role="alert">{solo.error}</p>}</section>}
      {settingsSection==='Solo Dev Management'&&solo.status.enabled&&<SoloDevSettings api={api} mutate={solo.mutate} revision={solo.status.revision}/>}
      {settingsSection==='Backup'&&<ProfileBackupSettings/>}
      {settingsSection==='Appearance'&&<ThemeSettings {...themeSettings} fail={fail}/>}
      {settingsSection==='Desktop'&&window.workbenchDesktop?.desktopSettings&&<DesktopSettings/>}
      {settingsSection==='Providers'&&<ProviderSettings api={api} onChange={()=>setProviderRevision(v=>v+1)}/>}
      {settingsSection==='MCP Servers'&&<McpPanel api={api} onInsert={text=>{go('New session');setDraft(old=>old?old+'\n\n'+text:text);}}/>}
      {settingsSection==='Skills'&&<SkillsSettings api={api} fail={fail} onUse={()=>{newSession();addSkill('skill',project?.id);}}/>}
      {settingsSection==='Browser'&&<BrowserSettings home={browserHome} onSave={url=>{localStorage.setItem('wb-browser-home',JSON.stringify(url));setBrowserHome(url);}}/>}
      {settingsSection==='Runtime'&&<section><h2>Runtime</h2><p className="runtime-status"><i className={'dot '+(connected?'ok':'')}/>{connected?'Connected':'Disconnected'}</p><ReferenceFileSettings api={api}/></section>}
      {settingsSection==='Runtime'&&<SupportStatus api={api} connected={connected}/>}
      {settingsSection==='Runtime'&&<UsageSummary sessions={state.sessions} projects={state.projects}/>}
      {settingsSection==='Help'&&<HelpPanel/>}
      {settingsSection==='Info'&&<InfoPanel version={state.version}/>}
     </div></div>
    </div>}
   </div>
   <MobileShortcuts active={inChat?'Chat':page} onNavigate={label=>{if(label==='Chat')backToChat();else go(label);}}/>
  </main>
  {<aside className="dock" style={{display:dockShown&&(project||['browser','council'].includes(activeTab?.type))?undefined:"none"}}><div className="resize-handle" onPointerDown={drag}/><div className="dock-bar"><IconButton icon={PanelRightClose} label="Collapse panel" panelToggle onClick={compact}/><div className="dock-tabs">{visibleTabs.map(t=>{const I=t.type==='custom'?tabIcons[t.custom.icon]||Folder:t.type==='custom-create'?Plus:kinds.find(k=>k[0]===t.type)?.[2]||Folder;return <div className={'dock-tab '+(active===t.id?'tab-active':'')} key={t.id}><button className="dock-tab-label" aria-pressed={active===t.id} onClick={()=>setActive(t.id)} title={t.title}><I size={13}/><span>{t.title}</span>{t.pinned&&<Pin size={10}/>}</button><button className="tab-close" aria-label={(t.type==='custom'?'Delete ':'Close ')+t.title} onClick={()=>t.type==='custom'?deleteCustom(t.custom):closeTab(t)}><X size={11}/></button></div>})}</div><div className="menu-anchor"><IconButton icon={Plus} label="Add panel" onClick={()=>setMenu(!menu)}/>{menu&&<div className="dropdown">{[...kinds,['custom-create','Add New',Plus]].map(([type,n,I])=><button key={type} onClick={()=>{if(type==='custom-create'){setMenu(false);openWorkspaceTool(type);}else addTab(type);}}><I size={15}/>{n}</button>)}</div>}</div><IconButton icon={activeTab?.pinned?PinOff:Pin} label={activeTab?.pinned?'Unpin pane':'Pin pane for pair mode'} onClick={pinActive} disabled={!activeTab||['browser','terminal','custom','custom-create'].includes(activeTab.type)||phone}/><IconButton icon={full?Minimize2:Maximize2} label={full?'Restore panel':'Expand panel'} panelToggle onClick={()=>setFull(!full)}/></div>
   <div className={'dock-body '+(pinnedTabs.length?'pair-active':'')} >{visibleTabs.map(t=><div key={t.id} className={'tab-body '+(active===t.id?'active-pane':'pinned-pane')} style={{display:active===t.id||pinnedTabs.some(p=>p.id===t.id)?'flex':'none'}}>{pinnedTabs.length>0&&<div className="pair-label"><span>{t.title}</span><span className="spacer"/>{t.pinned&&<button className="icon-btn" aria-label={'Unpin '+t.title} onClick={()=>setTabs(ts=>ts.map(x=>x.id===t.id?{...x,pinned:false}:x))}><PinOff size={13}/></button>}</div>}
    {t.type==='council'&&<CouncilPanel project={project} api={api} onSend={text=>{if(draft.trim()&&!confirm('Replace the current composer draft with this Council follow-up?'))return;ensureComposer(project?.id);setDraft(text);composerRef.current?.focus();}}/>}
    {t.type==='custom-create'&&<CreateTab create={createCustom}/>}
    {t.type==='custom'&&<CustomTabPanel key={t.id} tab={t.custom} update={updateCustom} refresh={refreshCustom}/>}
    {t.type==='files'&&<FilePanel tab={t} project={project} fail={fail} active={active===t.id&&dockShown&&(!phone||mobileDock||full)} onOpenPreview={url=>openProjectPreview(t.projectId,url)} update={patch=>setTabs(ts=>ts.map(x=>x.id===t.id?{...x,...patch}:x))}/>}
    {t.type==='terminal'&&<Terminal tab={t} projectId={t.projectId} subscribe={subscribe} send={send} visible={active===t.id&&dockShown}/>}
    {t.type==='browser'&&<BrowserPanel tab={t} home={browserHome} fail={fail} visible={active===t.id&&dockShown&&!modal&&!refMenu&&!previewFile&&!fullscreenArtifact} projectId={t.projectId} update={patch=>setTabs(ts=>ts.map(x=>x.id===t.id?{...x,...patch}:x))}/>}
    {t.type==='review'&&<ReviewPanel tab={t} project={project} fail={fail} captured={state.references?.find(r=>r.id===t.referenceId)}/>}
    {['artifacts','pdf'].includes(t.type)&&<ArtifactPanel project={project} tab={t} onlyPdf={t.type==='pdf'} api={api} fail={fail} active={dockShown&&(!phone||mobileDock||full)&&(active===t.id||t.pinned)} setFullscreenArtifact={setFullscreenArtifact} update={patch=>setTabs(ts=>ts.map(x=>x.id===t.id?{...x,...patch}:x))}/>}
    
    {t.type==='activity'&&<>{t.reviewId&&<pre>{state.inbox?.find(i=>i.id===t.reviewId)?.summary}</pre>}<AgentActivityPanel sessions={state.sessions.filter(s=>s.projectId===t.projectId)} logs={Object.entries(activity).filter(([id])=>state.sessions.some(s=>s.id===id&&s.projectId===t.projectId)).flatMap(([,items])=>items.filter(item=>item.text))}/></>}
   </div>)}{!visibleTabs.length&&<div className="panel-pad"><p className="sub">Add a panel to open project tools.</p></div>}</div>
  </aside>}
  {error&&<div className="toast" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
  {previewFile?.sessionId===session?.id&&previewFile&&<ChatFilePreview key={previewFile.id||previewFile.name} sessionId={session.id} file={previewFile} api={api} fail={fail} close={()=>setPreviewFile(null)}/>}
  {modal==='email-browser'&&<Modal title="Gmail" close={()=>setModal('')}>{project?<EmailPanel project={project} tab={{}} api={api} fail={fail}/>:<p>Select a project first.</p>}</Modal>}
  {modal==='model'&&<Modal title="Enter model ID" close={()=>setModal('')}><form onSubmit={e=>{e.preventDefault();const m=customModel.trim();if(!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/.test(m)){fail(Error('Enter a valid model ID'));return;}setModel(m);localStorage.setItem('wb-models',JSON.stringify({...getStored('wb-models',{}),[agent]:m}));setModal('');}}><label>Provider model ID<input autoFocus required placeholder="Model name or provider/model" value={customModel} onChange={e=>setCustomModel(e.target.value)}/></label><button className="primary">Use model</button></form></Modal>}
  {modal==='edit-project'&&editingProject&&<Modal title="Edit project" close={()=>setModal('')}><ProjectForm api={api} initial={editingProject} submit={async b=>{await api('projects','PATCH',{...b,id:editingProject.id});setModal('');await refresh();}}/></Modal>}
  {modal==='project'&&<Modal title="Create project" close={()=>setModal('')}><ProjectForm api={api} submit={async b=>{const p=await api('projects','POST',b);setProjectId(p.id);setModal('');if(page!=='New session')setPage('Projects');await refresh();}}/></Modal>}
  {modal==='trigger'&&<Modal title="Create event trigger" close={()=>setModal('')}><TriggerForm projects={state.projects} agents={state.agents} projectId={project?.id} api={api} fail={fail} submit={async b=>{const r=await api('triggers','POST',b);setModal('');go('Automations');if(r.webhookToken){setWebhookSecret(r);setModal('webhook-secret');}refresh();}}/></Modal>}
  {modal==='webhook-secret'&&webhookSecret&&<Modal title="Webhook credentials" close={()=>{setWebhookSecret(null);setModal('')}}><WebhookSecret info={webhookSecret} close={()=>{setWebhookSecret(null);setModal('')}}/></Modal>}
  {modal==='schedule'&&<Modal title="Schedule a task" close={()=>setModal('')}><ScheduleForm projects={state.projects} agents={state.agents} projectId={project?.id} suggestion={suggestion} submit={async b=>{try{await api('schedules','POST',b);setModal('');setPage('Automations');refresh();}catch(e){fail(e);}}}/></Modal>}
  {modal==='connection-setup'&&<Modal title="Connection setup" close={()=>setModal('')}><p className="sub">Register an OAuth application with the provider, then set its client ID on the host. Canva also requires a client secret. Desktop mode uses OS credential storage.</p><p className="sub">See the README for environment variables and callback URLs. Restart Workbench after changing the configuration.</p><button className="secondary" onClick={()=>setModal('')}>Done</button></Modal>}
  {modal==='connection-data'&&connectionResult&&<Modal title={connectionResult.name} close={()=>setModal('')}><pre className="connection-data">{JSON.stringify(connectionResult.data,null,2)}</pre></Modal>}
  {modal==='palette'&&<CommandPalette api={api} state={state} projectId={project?.id} tabs={tabs} kinds={kinds} actions={paletteActions} close={()=>setModal('')} fail={fail}/>}
  {modal==='mobile-pair'&&<Modal title="Pair a phone" close={()=>setModal('')}><MobilePairing/></Modal>}
  {modal==='customize-sidebar'&&<Modal title="Customize sidebar" close={()=>setModal('')}><SidebarCustomization layout={sidebarLayout} tools={sidebarTools} onChange={updateSidebarLayout}/></Modal>}
  <ReferenceMenu menu={refMenu} close={()=>setRefMenu(null)}/>
 </div></ReferenceContext.Provider>;
}
function SessionList({sessions,state,select,remove}){return <div className="rows">{sessions.map(s=><div className="session-list-item" key={s.id}><button className="session-row" onClick={()=>select(s)}><MessageSquare size={16}/><span className="session-name">{s.title}<small>{state.projects.find(p=>p.id===s.projectId)?.name}</small></span><span className="row-agent">{state.agents.find(a=>a.id===s.agent)?.name}</span><span className="badge">{s.status}</span><small>{time(s.updated)}</small></button><IconButton icon={Trash2} label={'Delete session '+s.title} disabled={s.status==='running'} onClick={()=>remove(s)}/></div>)}</div>}
function ScheduleForm({projects,agents,projectId,suggestion,submit}){
 const [name,N]=useState(suggestion?.title||''),[prompt,T]=useState(suggestion?.prompt||''),[project,P]=useState(suggestion?.projectId||projectId||projects[0]?.id||''),[agent,A]=useState('pi'),[frequency,F]=useState('daily'),[date,D]=useState('');
 return <form onSubmit={e=>{e.preventDefault();submit({name,prompt,projectId:project,agent,frequency,nextRun:date?new Date(date).toISOString():undefined});}}>
 <label>Task name<input required value={name} onChange={e=>N(e.target.value)}/></label><label>Project<select value={project} onChange={e=>P(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>Agent<select value={agent} onChange={e=>A(e.target.value)}>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 <label>Repeat<select value={frequency} onChange={e=>F(e.target.value)}>{['once','hourly','daily','weekly'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>First run<input type="datetime-local" value={date} onChange={e=>D(e.target.value)}/></label>
 <label>Instructions<textarea required value={prompt} onChange={e=>T(e.target.value)}/></label><button className="primary">Save task</button></form>
}
const FilePDF=lazy(()=>import('./FilePDF.jsx'));
function FilePanel({tab,project,fail,update,active,onOpenPreview}){
 const refs=useReferences(),[selection,selectRange]=useState(null),[source,setSource]=useState(false);
 const [explorerPath,setExplorerPath]=useState(tab.file||'');
 const [entries,E]=useState({}),[expanded,X]=useState(()=>tab.expanded||{ '':true });
 const [operation,setOperation]=useState(null),[itemName,setItemName]=useState(''),[busy,setBusy]=useState(false),[operationError,setOperationError]=useState('');
 const uploadInput=useRef(null);
 const live=useLiveDocument({projectId:project.id,tabId:tab.id,api,fail}),doc=live.doc,file=doc?.path;
 async function list(p){try{const d=await api('files?project='+project.id+'&path='+encodeURIComponent(p));E(v=>({...v,[p]:d.entries||[]}));}catch(e){fail(e);}}
 useEffect(()=>{list('');for(const [p,v] of Object.entries(expanded))if(p&&v)list(p);},[project.id]);
 useEffect(()=>{const refresh=event=>{if(event.detail.projectId!==project.id)return;list('');for(const [p,v] of Object.entries(expanded))if(p&&v)list(p);};window.addEventListener('workbench-files-changed',refresh);return()=>window.removeEventListener('workbench-files-changed',refresh);},[project.id,expanded]);
 const renderable=isRenderableText(file);
 async function open(p){setExplorerPath(p);if(await live.open(p)){setSource(false);selectRange(null);update({file:p});}}
 useEffect(()=>{if(tab.file&&tab.file!==file)open(tab.file);},[project.id,tab.file]);
 function toggle(p){setExplorerPath(p);if(!expanded[p]&&!entries[p])list(p);const n={...expanded,[p]:!expanded[p]};X(n);update({expanded:n});}
 const parentOf=p=>p.split('/').slice(0,-1).join('/');
 const selectedEntry=(entries[parentOf(explorerPath)]||[]).find(e=>e.name===explorerPath.split('/').at(-1));
 const selectedDirectory=selectedEntry?.directory?explorerPath:parentOf(explorerPath);
 function begin(action,path=explorerPath){setOperation({action,path});setItemName(action==='rename'?path.split('/').at(-1):'');setOperationError('');}
 async function uploadFiles(event){
  const files=[...event.target.files];event.target.value='';if(!files.length)return;
  setBusy(true);
  try{
   for(const file of files){
    if(file.size>2_500_000)throw Error(file.name+' exceeds the 2.5 MB upload limit.');
    const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});
    await api('files/manage','POST',{projectId:project.id,path:(selectedDirectory?selectedDirectory+'/':'')+file.name,action:'upload-file',content});
   }
  }catch(error){fail(error);}finally{await list(selectedDirectory);setBusy(false);}
 }
 async function manage(event){
  event.preventDefault();if(!operation||busy)return;
  const {action,path}=operation;
  if(action!=='delete'&&(!itemName.trim()||/[\\/]/.test(itemName))){setOperationError('Enter a single file or folder name.');return;}
  const destination=action.startsWith('create-')?(path?path+'/':'')+itemName.trim():path;
  const affected=file&&(file===path||file.startsWith(path+'/'))&&!action.startsWith('create-');
  if(affected&&doc?.dirty&&!confirm('Discard the unsaved changes to this file?'))return;
  setBusy(true);setOperationError('');
  try{
   if(affected){await live.reset();update({file:null});}
   const result=await api('files/manage','POST',{projectId:project.id,path:destination,action,name:itemName.trim()});
   const next={...expanded,'':true};if(action==='rename'||action==='delete')for(const p of Object.keys(next))if(p===path||p.startsWith(path+'/'))delete next[p];let folder=action.startsWith('create-')?path:parentOf(path);
   while(folder){next[folder]=true;folder=parentOf(folder);}
   E({});X(next);update({expanded:next});
   await Promise.all(Object.keys(next).filter(p=>next[p]).map(list));
   if(action==='create-folder'){const n={...next,[result.path]:true};X(n);update({expanded:n});}
   setExplorerPath(action==='delete'?parentOf(path):result.path);
   if(action==='create-file'||(action==='rename'&&affected&&file===path)){await open(result.path);}
   setOperation(null);
  }catch(error){setOperationError(error.message);}
  finally{setBusy(false);}
 }
 function tree(p,depth=0){return (entries[p]||[]).map(e=>{const f=p?p+'/'+e.name:e.name;const draft={projectId:project.id,kind:'file',title:f,locator:{path:f}};return <React.Fragment key={f}><button className={'tree-row '+(explorerPath===f?'tree-active':'')} style={{paddingLeft:12+depth*15}} onClick={()=>e.directory?toggle(f):open(f)} draggable={!e.directory&&!/\.pdf$/i.test(f)} onDragStart={e2=>!e.directory&&dragReference(e2,draft)} onContextMenu={e2=>{e2.preventDefault();setExplorerPath(f);begin('menu',f);}}>{e.directory?(expanded[f]?<ChevronDown size={13}/>:<ChevronRight size={13}/>):<span className="tree-gap"/>}<FileTypeIcon name={e.name} directory={e.directory} expanded={expanded[f]}/><span>{e.name}</span></button>{e.directory&&expanded[f]&&tree(f,depth+1)}</React.Fragment>});}
 return <div className="file-panel"><div className="panel-heading"><Folder size={16}/><b>{project.name}</b><span className="spacer"/><IconButton icon={RefreshCw} label="Refresh files" onClick={()=>{for(const p of Object.keys(entries))list(p);}}/></div>
 <div className="file-panel-actions"><FileOpenActions files target={{projectId:project.id,path:explorerPath}} api={api} fail={fail}/>
  <PhoneFileBrowserAction projectId={project.id} path={selectedEntry&&!selectedEntry.directory?explorerPath:doc?.path===explorerPath?explorerPath:''} api={api} fail={fail}/>
  <ProjectPreviewActions projectId={project.id} path={explorerPath} active={active} api={api} onOpen={onOpenPreview} fail={fail}/>
 </div>
 <div className="file-management-bar" role="group" aria-label="Manage project files">
  <button title="New file in selected folder" onClick={()=>begin('create-file',selectedDirectory)}><FilePlus size={15}/>New file</button>
  <button title="New folder in selected folder" onClick={()=>begin('create-folder',selectedDirectory)}><FolderPlus size={15}/>New folder</button>
  <button disabled={busy} onClick={()=>uploadInput.current?.click()}><Upload size={15}/>Upload</button>
  <input ref={uploadInput} type="file" multiple hidden onChange={uploadFiles}/>
  <button disabled={!selectedEntry} onClick={()=>begin('rename')}><Pencil size={15}/>Rename</button>
  <button disabled={!selectedEntry} onClick={()=>begin('delete')}><Trash2 size={15}/>Delete</button>
 </div>
 {operation&&<div className="file-operation" role="dialog" aria-label="Manage file">
  {operation.action==='menu'?<><b>{operation.path.split('/').at(-1)}</b>
   <button onClick={()=>begin('create-file',(entries[parentOf(operation.path)]||[]).find(e=>e.name===operation.path.split('/').at(-1))?.directory?operation.path:parentOf(operation.path))}><FilePlus size={15}/>New file</button>
   <button onClick={()=>begin('create-folder',(entries[parentOf(operation.path)]||[]).find(e=>e.name===operation.path.split('/').at(-1))?.directory?operation.path:parentOf(operation.path))}><FolderPlus size={15}/>New folder</button>
   <button onClick={()=>begin('rename',operation.path)}><Pencil size={15}/>Rename</button>
   <button onClick={()=>begin('delete',operation.path)}><Trash2 size={15}/>Delete</button>
   {selectedEntry&&!selectedEntry.directory&&<button onClick={()=>{const path=operation.path;setOperation(null);refs.menu({preventDefault(){},clientX:window.innerWidth/2,clientY:window.innerHeight/2},{projectId:project.id,kind:'file',title:path,locator:{path}});}}>Reference</button>}
   <button onClick={()=>setOperation(null)}>Cancel</button></>:
   <form onSubmit={manage}><b>{operation.action==='delete'?'Delete '+operation.path+'?':operation.action==='rename'?'Rename item':operation.action==='create-file'?'New file':'New folder'}</b>
   {operation.action==='delete'?<p>This permanently deletes the item and its contents.</p>:<input autoFocus required aria-label="Item name" value={itemName} onChange={e=>setItemName(e.target.value)}/>}
   {operationError&&<p role="alert">{operationError}</p>}
   <button disabled={busy} type="submit">{operation.action==='delete'?'Delete':'Save'}</button><button type="button" disabled={busy} onClick={()=>setOperation(null)}>Cancel</button></form>}
 </div>}
 <div className="file-columns"><div className="tree">{tree('')}</div><div className="file-preview">{['word','spreadsheet'].includes(doc?.type)?<OfficePreview key={file} doc={doc}/>:doc?.type==='pdf'?<Suspense fallback={<p className="panel-pad sub">Loading PDF…</p>}><FilePDF key={file} projectId={project.id} file={file} initialPage={tab.pdfPage}/></Suspense>:doc?.type==='video'?<VideoPreview key={project.id+':'+file} file={file} projectId={project.id} active={active}/>:doc?.type==='image'?<div className="artifact-image"><img alt={file} src={'/api/image?project='+encodeURIComponent(project.id)+'&path='+encodeURIComponent(file)}/></div>:<div className="editor-section"><div className="panel-heading"><FileCode size={15}/><b>{file||'File preview'}{doc?.dirty?' •':''}</b><span className="spacer"/>{renderable&&<button className="secondary preview-toggle" onClick={()=>setSource(value=>!value)}>{source?'Preview':'Source'}</button>}{file&&<ReferenceButton short draft={selectionDraft({projectId:project.id,path:file,...(selection||{text:doc.content})})}/>} {doc?.dirty&&<button className="secondary" onClick={live.save}>Save</button>}</div>
 {doc?.conflict&&<div className="conflict-banner">File changed on disk. <button onClick={live.reload}>Reload (discard draft)</button></div>}
 {renderable&&!source?<TextPreview file={file} content={doc.content} projectId={project.id} onOpen={open}/>:file?<Suspense fallback={<p className="sub">Loading editor…</p>}><Editor file={file} content={doc.content} range={tab.range} onSelection={selectRange} onReference={r=>refs.publish(selectionDraft({projectId:project.id,path:file,...r})).catch(()=>{})} onChange={live.change}/></Suspense>:<div className="panel-pad sub">Select a file to preview and edit it.</div>}</div>}</div></div></div>
}
function BrowserSettings({home,onSave}){
 const [value,setValue]=useState(home),[message,setMessage]=useState(''),[error,setError]=useState('');
 function save(event){
  event.preventDefault();
  const next=browserHomeUrl(value);
  if(!next){setError('Enter an HTTP or HTTPS website address.');return;}
  onSave(next);setValue(next);setError('');setMessage('Browser home page saved.');
 }
 return <section><h2>Browser</h2><form className="browser-settings-form" onSubmit={save}>
  <label>Home page<input inputMode="url" autoComplete="url" required value={value} onChange={event=>{setValue(event.target.value);setError('');setMessage('');}}/></label>
  <p className="sub">New browser panels open this page.</p>
  <button type="submit" className="primary">Save home page</button>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 </form></section>;
}
function BrowserPanel({tab,home,visible,update,projectId,fail}){
 const refs=useReferences(),[captured,cap]=useState(null);
 const url=tab.url||home;
 const viewport=tab.viewport||'desktop';
 const interactivePreview=tab.projectPreview&&tab.previewOrigin?.startsWith('http://127.0.0.1:')&&tab.previewOrigin!==location.origin&&url.startsWith(tab.previewOrigin+'/');
 const [address,A]=useState(url);const box=useRef(null);
 const desktop=!!window.workbenchDesktop;
 useEffect(()=>window.workbenchDesktop?.onBrowserReference?.(r=>{if(r.tabId===tab.id){const draft={projectId,kind:'browser',title:r.title||r.url,locator:{tabId:tab.id,url:r.url,selector:r.selector},text:r.text};cap(draft);if(r.attach)refs.publish(draft).catch(()=>{});}}),[tab.id,projectId,refs]);
 async function capture(){try{const r=await window.workbenchDesktop.browserCapture(tab.id);const draft={projectId,kind:'browser',title:r.title||r.url,locator:{tabId:tab.id,url:r.url,selector:r.selector},text:r.text};cap(draft);await refs.publish(draft);}catch(e){alert(e.message)}}
 useEffect(()=>{A(url);if(desktop)window.workbenchDesktop.browserNavigate(tab.id,url,!!tab.agentOwned);},[desktop,tab.id,url,tab.revision,tab.agentOwned]);
 function navigate(raw){let next=raw.trim();if(!next)return;if(!/^https?:\/\//i.test(next))next=/^[\w.-]+(:\d+)?(\/|$)/.test(next)?'https://'+next:'https://www.google.com/search?q='+encodeURIComponent(next);try{const u=new URL(next);if(!['http:','https:'].includes(u.protocol))return;}catch{return;}A(next);update({url:next,agentOwned:false});if(desktop&&next===url)window.workbenchDesktop.browserNavigate(tab.id,next);}
 useEffect(()=>{if(!desktop)return;const el=box.current;
  const layout=()=>{const r=el.getBoundingClientRect();window.workbenchDesktop.browserBounds(tab.id,{x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)},visible&&r.width>0&&r.height>0,viewport);};
  const obs=new ResizeObserver(layout);obs.observe(el);window.addEventListener('resize',layout);layout();return()=>{obs.disconnect();window.removeEventListener('resize',layout);window.workbenchDesktop.browserBounds(tab.id,{},false);};
 },[desktop,visible,tab.id,url,viewport]);
 return <div className="browser-panel"><form className="browser-toolbar" onSubmit={e=>{e.preventDefault();navigate(address);}}>
 {desktop&&<><IconButton icon={ArrowLeft} label="Back" onClick={()=>window.workbenchDesktop.browserAction(tab.id,'back')}/><IconButton icon={ArrowRight} label="Forward" onClick={()=>window.workbenchDesktop.browserAction(tab.id,'forward')}/></>}
 <input aria-label="Browser address" placeholder="Search or enter URL" value={address} onChange={e=>A(e.target.value)}/><button className="icon-btn" aria-label="Navigate"><ArrowRight size={16}/></button>
 {desktop?<><IconButton icon={ExternalLink} label="Open in browser" onClick={()=>window.workbenchDesktop.browserOpenExternal(tab.id,url).catch(fail)}/><button type="button" className="icon-btn" title="Capture browser selection" aria-label="Capture browser selection" onClick={capture}><AtSign size={16}/></button></>:<a className="icon-btn" href={url} target="_blank" rel="noopener noreferrer" title="Open in browser" aria-label="Open in browser"><ExternalLink size={17} aria-hidden="true"/></a>}</form>{captured&&<div className="browser-capture"><ReferenceButton draft={captured}>Reference selection</ReferenceButton></div>}
 <div className="browser-viewport-bar"><ViewportSelector value={viewport} onChange={value=>update({viewport:value})}/></div>
 <DeviceViewport mode={viewport} native={desktop} surfaceRef={box}>
  <div className="browser-content">{!desktop&&<iframe key={tab.revision} title="Web preview" src={url} sandbox={'allow-scripts allow-forms allow-popups'+(interactivePreview?' allow-same-origin':'')}/>}</div>
 </DeviceViewport></div>
}
function ReviewPanel({project,fail,tab={},captured}){
 const [sourceView,setSourceView]=useState(false);
 const refs=useReferences(),[hunks,H]=useState([]);
 const [diff,D]=useState(null),[selected,S]=useState(tab.file||''),[versions,V]=useState(null);
 const previewPatch=useMemo(()=>versions?makeChangePatch(versions.original,versions.modified,selected):null,[versions,selected]);
 function load(){api('diff?project='+project.id).then(d=>{D(old=>JSON.stringify(old)===JSON.stringify(d)?old:d);S(v=>v||d.files?.[0]?.path||'');}).catch(fail);}
 useEffect(()=>{load();const listener=setInterval(load,3500);return()=>clearInterval(listener)},[project.id]);
 useEffect(()=>{if(!selected){V(null);H([]);return}let alive=true;const update=()=>{api('diff/file?project='+project.id+'&path='+encodeURIComponent(selected)).then(v=>{if(alive)V(old=>JSON.stringify(old)===JSON.stringify(v)?old:v)}).catch(()=>{});api('diff/hunks?project='+project.id+'&path='+encodeURIComponent(selected)).then(v=>{if(alive)H(old=>JSON.stringify(old)===JSON.stringify(v)?old:v)}).catch(()=>{})};update();const t=setInterval(update,2500);return()=>{alive=false;clearInterval(t)}},[selected,project.id,diff]);
 return <div className="file-panel"><div className="panel-heading"><FileDiff size={16}/><b>Review changes</b><span className="spacer"/><IconButton icon={RefreshCw} label="Refresh changes" onClick={load}/></div>
 {captured?<div className="pane-scroll panel-pad"><b>{captured.title}</b><StoredChangePreview reference={captured}/><ReferenceChip reference={captured}/></div>:!diff?<p className="panel-pad sub">Loading changes…</p>:!diff.git||!diff.files.length?<p className="panel-pad sub">{!diff.git?'This folder is not a Git repository.':'Working tree is clean.'}</p>:<>
 <div className="tree">{diff.files.map(f=><button className={'tree-row '+(selected===f.path?'tree-active':'')} key={f.path} onClick={()=>S(f.path)}><span>{f.status}</span>{f.path}</button>)}</div>
 {versions&&<div className="editor-section"><div className="panel-heading"><FileCode size={15}/><b>{selected}</b><span className="spacer"/><button className="secondary" onClick={()=>setSourceView(v=>!v)}>{sourceView?'Changes':'Source diff'}</button><ReferenceButton short draft={{projectId:project.id,kind:'diff',title:selected+' · diff',locator:{path:selected},text:previewPatch||'Change too large to summarize. Open the source diff.'}}/></div>{sourceView?<Suspense fallback={<p className="sub">Loading diff…</p>}><DiffEditor file={selected} {...versions} onReference={r=>refs.publish(selectionDraft({projectId:project.id,kind:"diff",path:selected,...r})).catch(()=>{})}/></Suspense>:<div className="pane-scroll panel-pad"><ChangePreview text={previewPatch||'Change too large to summarize. Open the source diff.'}/></div>}{hunks.length>0&&<div className="diff-hunks">{hunks.map(h=><ReferenceButton key={h.index} draft={{projectId:project.id,kind:'diff',title:selected+' · '+h.header,locator:{path:selected,hunk:h.index,header:h.header},text:h.text}}>{h.header}</ReferenceButton>)}</div>}</div>}</>}
 </div>
}
createRoot(document.getElementById('root')).render(<WorkAuthGate host><App/></WorkAuthGate>);
if('serviceWorker' in navigator&&import.meta.env.PROD&&!window.workbenchDesktop){
 window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
}

