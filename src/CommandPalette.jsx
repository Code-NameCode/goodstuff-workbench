import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Search,CornerDownLeft,Folder,MessageSquare,FileCode,PanelTop,BookOpen,Play,AtSign,Inbox,Command,FileText,Mail} from 'lucide-react';
const icons={project:Folder,session:MessageSquare,file:FileCode,artifact:FileText,tab:PanelTop,skill:BookOpen,job:Play,reference:AtSign,nav:Inbox,email:Mail};
function recent(){try{return JSON.parse(localStorage.getItem('wb-recent-actions')||'[]')}catch{return []}}
export default function CommandPalette({api,state,projectId,tabs,kinds,actions,close,fail}){
 const [query,Q]=useState(''),[index,I]=useState(0),[results,R]=useState([]),[rec,S]=useState(recent),[loading,L]=useState(false),[emails,E]=useState([]);
 const list=useRef(null),input=useRef(null);
 useEffect(()=>{input.current?.focus()},[]);
 useEffect(()=>{if(!state.connections?.some(c=>c.id==='gmail'&&c.connected))return;let live=true;const timer=setTimeout(()=>api('email/recent?q='+encodeURIComponent(query.replace(/^email\s*/i,''))).then(r=>{if(live)E(r)}).catch(()=>{}),query?400:0);return()=>{live=false;clearTimeout(timer)}},[query,state.connections?.some(c=>c.id==='gmail'&&c.connected)]);
 useEffect(()=>{let live=true;L(true);const timer=setTimeout(()=>api('search?project='+encodeURIComponent(projectId||'')+'&q='+encodeURIComponent(query)).then(r=>{if(live)R(r)}).catch(()=>{if(live)R([])}).finally(()=>{if(live)L(false)}),100);return()=>{live=false;clearTimeout(timer)}},[query,projectId]);
 const items=useMemo(()=>{
  const items=[
   {id:'nav:new',kind:'nav',title:'New session',detail:'Create an agent session',run:actions.newSession},
   {id:'nav:inbox',kind:'nav',title:'Open Inbox',detail:'Review agent activity',run:()=>actions.go('Inbox')},
   {id:'nav:research',kind:'nav',title:'Open Deep Research',detail:'Manage background research agents and reports',run:()=>actions.go('Deep Research')},
   {id:'nav:automations',kind:'nav',title:'Open Automations',detail:'Manage background triggers',run:()=>actions.go('Automations')},
   ...state.projects.map(p=>({id:'project:'+p.id,kind:'project',title:p.name,detail:'Open project',run:()=>actions.openProject(p.id)})),
   ...state.sessions.map(s=>({id:'session:'+s.id,kind:'session',title:s.title,detail:'Session · '+(state.projects.find(p=>p.id===s.projectId)?.name||''),run:()=>actions.selectSession(s)})),
   ...tabs.map(t=>({id:'tab:'+t.id,kind:'tab',title:'Switch to '+t.title,detail:state.projects.find(p=>p.id===t.projectId)?.name||'Pane',run:()=>actions.switchTab(t)})),
   ...kinds.map(([type,title])=>({id:'pane:'+type,kind:'tab',title:'Open '+title,detail:'Add workspace pane',run:()=>actions.addTab(type)})),
   ...(state.references||[]).map(r=>({id:'ref:'+r.id,kind:'reference',title:'Attach '+r.title,detail:r.kind+' · '+(state.projects.find(p=>p.id===r.projectId)?.name||''),run:()=>actions.attach(r)})),
   ...[...(state.triggers||[]),...(state.schedules||[])].map(t=>({id:'trigger:'+t.id,kind:'job',title:'Run '+t.name,detail:'Background task',run:()=>actions.runJob(t)})),
   ...emails.map(m=>({id:'email:'+m.threadId,kind:'email',title:'Attach email: '+m.subject,detail:m.from,run:()=>actions.attachEmail(m)})),
   ...results.filter(r=>!r.projectId||state.projects.some(p=>p.id===r.projectId)).flatMap(r=>r.kind==='skill'?[{...r,id:'skill:'+r.projectId+':'+r.name,title:'Use /'+r.name,run:()=>actions.skill(r)},{...r,id:'run-skill:'+r.projectId+':'+r.name,title:'Run /'+r.name+' now',detail:'Start agent session · '+r.detail,run:()=>actions.runSkill(r)}]:[
    {...r,id:'open:'+r.projectId+':'+r.path,title:r.path,run:()=>actions.openFile(r)},
    {...r,id:'attach:'+r.projectId+':'+r.path,kind:'reference',title:'Attach '+r.path,run:()=>actions.attachFile(r)}
   ])
  ];
  const q=query.trim().toLowerCase();const words=q.split(/\s+/).filter(Boolean);
  return items.filter(i=>words.every(w=>(i.title+' '+i.detail+' '+i.kind).toLowerCase().includes(w))).sort((a,b)=>{if(q){const ax=a.title.toLowerCase().startsWith(q),bx=b.title.toLowerCase().startsWith(q);return Number(bx)-Number(ax)}const ai=rec.indexOf(a.id),bi=rec.indexOf(b.id);return (ai<0?999:ai)-(bi<0?999:bi)}).slice(0,90)
 },[state,results,tabs,kinds,query,rec,actions,emails]);
 useEffect(()=>I(0),[query]);useEffect(()=>{if(index>=items.length)I(Math.max(0,items.length-1));list.current?.children[index]?.scrollIntoView({block:'nearest'})},[index,items.length]);
 async function execute(item){if(!item)return;const next=[item.id,...rec.filter(x=>x!==item.id)].slice(0,20);localStorage.setItem('wb-recent-actions',JSON.stringify(next));S(next);close();try{await item.run()}catch(e){fail(e)}}
 function key(e){if(e.key==='Escape'){e.stopPropagation();close();return}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();I(i=>items.length?(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length:0)}if(e.key==='Enter'){e.preventDefault();execute(items[index])}}
 return <div className="palette-overlay" onMouseDown={close}><section className="command-palette" role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={e=>e.stopPropagation()} onKeyDown={key}>
 <div className="palette-input"><Search size={20}/><input ref={input} aria-label="Search commands" placeholder="Find a file, session, skill, or action…" value={query} onChange={e=>Q(e.target.value)} aria-controls="palette-results" aria-activedescendant={items[index]?'palette-result-'+index:undefined}/><kbd>Esc</kbd></div>
 <div className="palette-label">{query?'Search results':rec.length?'Recent actions & commands':'Workspace commands'}{loading&&<small>Searching…</small>}</div>
 <div className="palette-results" ref={list} id="palette-results" role="listbox">{items.map((item,i)=>{const Icon=icons[item.kind]||Command;return <button type="button" role="option" aria-selected={index===i} id={'palette-result-'+i} key={item.id} className={i===index?'highlight':''} onMouseEnter={()=>I(i)} onClick={()=>execute(item)}><span className="palette-icon"><Icon size={17}/></span><span className="palette-copy"><b>{item.title}</b><small>{item.detail}</small></span><span className="palette-kind">{item.kind}</span>{index===i&&<CornerDownLeft size={15}/>}</button>})}{!items.length&&<p className="panel-pad sub">No matching actions.</p>}</div>
 <footer><span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span><span><kbd>Enter</kbd> Run</span><span><kbd>Esc</kbd> Close</span></footer>
 </section></div>
}
