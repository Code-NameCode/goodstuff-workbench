import React,{useEffect,useId,useRef,useState} from 'react';
import {Check,ChevronDown,Folder,FolderOpen,MessageSquare,Plus,Search} from 'lucide-react';
import ProjectIcon from './ProjectIcon.jsx';

export default function ComposerProjectSelector({projects,value,onChange,onCreate}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 const root=useRef(null),trigger=useRef(null),search=useRef(null),id=useId();
 const selected=projects.find(project=>project.id===value);
 const filtered=projects.filter(project=>(project.name+' '+(project.path||'')).toLowerCase().includes(query.trim().toLowerCase()));
 function close(focus=false){setOpen(false);setQuery('');if(focus)requestAnimationFrame(()=>trigger.current?.focus());}
 useEffect(()=>{
  if(!open)return;
  search.current?.focus();
  function outside(event){if(!root.current?.contains(event.target))close();}
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[open]);
 function keydown(event){
  if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();close(true);return;}
  if(!open||!['ArrowDown','ArrowUp'].includes(event.key))return;
  const buttons=[...root.current.querySelectorAll('[data-project-option]')];
  const index=buttons.indexOf(document.activeElement);
  const next=event.key==='ArrowDown'?index+1:index<0?buttons.length-1:index-1;
  if(buttons[next]){event.preventDefault();buttons[next].focus();}else if(next<0){event.preventDefault();search.current?.focus();}
 }
 function choose(projectId){onChange(projectId);close(true);}
 return <div className="composer-project-picker" ref={root} onKeyDown={keydown} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))close();}}>
  <button ref={trigger} type="button" className="project-picker-trigger" aria-label="Project" aria-expanded={open} aria-controls={id} onClick={()=>open?close():setOpen(true)}>
   <span className="project-picker-icon">{selected?<ProjectIcon project={selected} size={15}/>:<Folder size={15}/>}</span><span className="project-picker-name">{selected?.name||'No project'}</span><ChevronDown size={14} className={open?'project-picker-chevron open':'project-picker-chevron'}/>
  </button>
  {open&&<div id={id} className="project-picker-popover" aria-label="Select project">
   <div className="project-picker-search"><Search size={15}/><input ref={search} value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find a project…" aria-label="Find a project"/></div>
   <div className="project-picker-list">
    {!query&&<button type="button" data-project-option onClick={()=>choose('')}><MessageSquare size={16}/><span><b>No project</b><small>Start a standalone chat</small></span>{!value&&<Check size={15}/>}</button>}
    {filtered.map(project=><button type="button" data-project-option key={project.id} onClick={()=>choose(project.id)}><ProjectIcon project={project} size={16}/><span><b>{project.name}</b>{project.path&&<small title={project.path}>{project.path}</small>}</span>{value===project.id&&<Check size={15}/>}</button>)}
    {query&&!filtered.length&&<p>No matching projects.</p>}
   </div>
   <button type="button" className="project-picker-create" data-project-option onClick={()=>{close();onCreate();}}><Plus size={16}/> Create project</button>
  </div>}
 </div>;
}
