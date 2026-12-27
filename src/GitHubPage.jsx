import React,{useState,useEffect} from 'react';
import GitHubCredentials from './GitHubCredentials.jsx';

export default function GitHubPage({projects,projectId,onProject,api,refresh,onAssist,fail}) {
 const project=projects.find(item=>item.id===projectId);
 const repositories=[...new Set([project?.githubPublishRepo,...(project?.githubRepositories||[])].filter(Boolean))];
 const [repository,setRepository]=useState('');
 const [input,setInput]=useState('');
 const [result,setResult]=useState(null);
 const [loading,setLoading]=useState(false);
 const [pushing,setPushing]=useState(false);
 const [pushResult,setPushResult]=useState('');
 const selected=repositories.includes(repository)?repository:repositories[0];

 useEffect(()=>{setResult(null);setLoading(false);},[project?.id,selected]);

 async function save(event) {
  event.preventDefault();
  try {
   const saved=await api('github/repositories','POST',{projectId:project.id,repository:input});
   setRepository(saved.find(item=>input.toLowerCase().includes(item.toLowerCase()))||saved.at(-1));
   setInput('');await refresh();
  } catch(error){fail(error);}
 }
 async function push(){
  const target=project.githubPublishRepo;
  if(!target||!confirm('Push the current branch to '+target+'?'))return;
  setPushing(true);setPushResult('');
  try{
   const result=await api('github/push','POST',{projectId:project.id,repository:target});
   setPushResult('Pushed '+result.branch+' to '+target+'.');
  }catch(error){setPushResult(error.message);}
  finally{setPushing(false);}
 }
 async function load() {
  setLoading(true);
  try {
   const data=await api('github/items?project='+encodeURIComponent(project.id)+'&repo='+encodeURIComponent(selected));
   setResult({key:project.id+'/'+selected,...data});
  } catch(error){fail(error);}
  finally{setLoading(false);}
 }
 const current=result?.key===project?.id+'/'+selected?result:null;
 return <div className="page-pad compact-page">
  <h1>GitHub</h1>
  <GitHubCredentials api={api} onChange={refresh}/>
  {!project?<p className="sub">Create a project to add a repository.</p>:<>
   <label>Project <select value={project.id} onChange={event=>onProject(event.target.value)}>{projects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
   <form className="github-form" onSubmit={save}><label>Repository<input required value={input} onChange={event=>setInput(event.target.value)} placeholder="owner/repository"/></label><button className="secondary">Add repository</button></form>
   {selected&&<div className="github-actions">
    <select aria-label="Saved repository" value={selected} onChange={event=>setRepository(event.target.value)}>{repositories.map(item=><option key={item}>{item}</option>)}</select>
    <button className="secondary" disabled={loading} onClick={load}>{loading?'Loading…':'Load issues and PRs'}</button>
    <button className="secondary" onClick={()=>onAssist(project.id,selected)}>Ask agent</button>
    <button className="text-btn" onClick={()=>api('github/repositories','POST',{projectId:project.id,repository:selected,action:'remove'}).then(refresh).catch(fail)}>Remove</button>
   </div>}
   {project.githubPublishRepo&&<div className="github-actions"><span>Push destination <strong>{project.githubPublishRepo}</strong></span><button className="secondary" disabled={pushing} onClick={push}>{pushing?'Pushing…':'Push current branch'}</button></div>}
   {!project.githubPublishRepo&&<p className="sub">Set the push destination in the project overview.</p>}
   {pushResult&&<p className="sub" role="status" style={{whiteSpace:'pre-wrap'}}>{pushResult}</p>}
   <p className="sub">Issues and pull requests use the GitHub CLI account on this computer.</p>
   {current?.partial&&<p className="sub">{current.partial} could not be loaded.</p>}
   {current&&!current.items.length&&<p className="sub">No open items returned.</p>}
   {current?.items.map(item=><article className="github-item" key={item.url}>
    <div><small>{item.kind==='pr'?'Pull request':'Issue'} #{item.number}</small><div>{item.title}</div></div>
    <button className="secondary" onClick={()=>onAssist(project.id,selected,item)}>Ask agent</button>
   </article>)}
  </>}
 </div>;
}
