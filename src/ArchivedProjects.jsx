import React,{useState} from 'react';
import {ArrowLeft,RotateCcw} from 'lucide-react';
import ProjectIcon from './ProjectIcon.jsx';

export default function ArchivedProjects({projects,api,onRestore,fail}){
 const [selected,setSelected]=useState(null),[busy,setBusy]=useState(false);
 const project=projects.find(item=>item.id===selected);
 async function restore(item){setBusy(true);try{await api('projects/archive','POST',{id:item.id,action:'restore'});setSelected(null);await onRestore();}catch(error){fail(error);}finally{setBusy(false);}}
 return <div className="page-pad projects-page">
  {project?<>
   <button type="button" className="text-btn overview-back" onClick={()=>setSelected(null)}><ArrowLeft size={15}/> Archived projects</button>
   <div className="page-heading"><div><div className="eyebrow">ARCHIVED PROJECT OVERVIEW</div><h1>{project.name}</h1>{project.description&&<p className="sub">{project.description}</p>}</div><button className="primary" disabled={busy} onClick={()=>void restore(project)}><RotateCcw size={16}/> Restore project</button></div>
   <div className="overview-stats"><div><span>Sessions</span><b>{project.sessionCount}</b></div><div><span>Automations</span><b>{(project.scheduleCount||0)+(project.triggerCount||0)}</b></div><div><span>Archived</span><b>{new Date(project.archivedAt).toLocaleDateString()}</b></div></div>
   <p className="overview-path" title={project.path}>{project.path}</p>
   {project.githubPublishRepo&&<p className="sub">GitHub: {project.githubPublishRepo}</p>}
   <section className="overview-section"><header><h2>Recent sessions</h2></header>{project.recentSessions?.length?<ul className="overview-list">{project.recentSessions.map(session=><li key={session.id}><span>{session.title}</span><small>{session.status} · {new Date(session.updated).toLocaleDateString()}</small></li>)}</ul>:<p className="sub">No sessions yet.</p>}</section>
   <p className="sub">Restore this project to open its sessions, files, and automations.</p>
  </>:<>
   <div className="page-heading"><div><h1>Archived projects</h1><p className="sub">View a project overview or restore it to your workspace.</p></div></div>
   {projects.length?<div className="rows">{projects.map(item=><div className="project-card" key={item.id}><ProjectIcon project={item} size={20}/><div className="project-list-description"><b>{item.name}</b><p title={item.path}>{item.path}</p></div><div className="project-list-actions"><button className="secondary" onClick={()=>setSelected(item.id)}>Overview</button><button className="secondary" disabled={busy} onClick={()=>void restore(item)}><RotateCcw size={15}/> Restore</button></div></div>)}</div>:<p className="sub">No archived projects.</p>}
  </>}
 </div>;
}
