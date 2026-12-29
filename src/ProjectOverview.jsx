import React,{useEffect,useId,useState,useRef} from 'react';
import {ArrowLeft,BookOpen,FileText,FolderClosed,FolderOpen,GitBranch,GitCommitHorizontal,MessageSquare,Pencil,Plus,RefreshCw,Trash2,Upload} from 'lucide-react';
import MarkdownPreview from './MarkdownPreview.jsx';
import GitHubCredentials from './GitHubCredentials.jsx';
import ProjectMemory from './ProjectMemory.jsx';
import {attachmentTypes,readUploads} from './uploads.js';
import './project-overview.css';

const changes={A:'Added',M:'Modified',D:'Deleted',R:'Renamed',C:'Copied',U:'Conflict','?':'Untracked','T':'Type changed'};
function dateLabel(value){
 const date=new Date(value);
 return value&&Number.isFinite(date.getTime())?date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'';
}
function Section({title,icon:Icon,controls,children,className=''}){
 return <section className={'overview-section '+className}>
  <header><h2><Icon size={16} aria-hidden="true"/>{title}</h2>{controls}</header>
  {children}
 </section>;
}
function FileLink({path,onOpen,children}){
 return <button type="button" className="overview-file-link" onClick={()=>onOpen(path)}>{children||path}</button>;
}

export default function ProjectOverview({project,sessions,api,onBack,onNewSession,onOpenFile,onSelectSession,onViewFiles,onEdit,onArchive,onDelete,onProjectChanged}){
 const [overview,setOverview]=useState(null),[refreshKey,refresh]=useState(0),[loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [ruleDraft,setRuleDraft]=useState(null),[filePath,setFilePath]=useState('');
 const [repoEditing,setRepoEditing]=useState(false),[repoValue,setRepoValue]=useState(''),[updateOrigin,setUpdateOrigin]=useState(false);
 const [readmeTheme,setReadmeTheme]=useState(()=>{try{return localStorage.getItem('goodstuff-readme-theme')==='light'?'light':'dark';}catch{return 'dark';}});
 function changeReadmeTheme(theme){setReadmeTheme(theme);try{localStorage.setItem('goodstuff-readme-theme',theme);}catch{}}
 const uploadInput=useRef(null),fileListId=useId();
 const currentSessions=[...sessions].sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));

 useEffect(()=>{
  let live=true;
  setLoading(true);setError('');
  api('projects/overview?project='+encodeURIComponent(project.id)).then(result=>{if(live)setOverview(result);})
   .catch(failure=>{if(live)setError(failure.message);})
   .finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[api,project.id,refreshKey]);

 async function mutate(action,body,message){
  setBusy(true);setError('');setNotice('');
  try{
   const context=await api('projects/context','POST',{action,projectId:project.id,...body});
   setOverview(current=>({...current,context}));
   setNotice(message);
   return true;
  }catch(failure){setError(failure.message);return false;}
  finally{setBusy(false);}
 }

 async function upload(event){
  const files=Array.from(event.currentTarget.files||[]);
  event.currentTarget.value='';
  if(!files.length)return;
  if(files.length>12||files.reduce((sum,file)=>sum+file.size,0)>2_500_000){setError('Upload up to 12 files totaling 2.5 MB at a time.');return;}
  setBusy(true);
  try{await mutate('upload',{files:await readUploads(files)},'Context files uploaded.');}
  catch(failure){setError(failure.message);setBusy(false);}
 }

 const {repository,readme,context}=overview||{};
 const savedRepo=project.githubPublishRepo||project.githubRepositories?.[0];
 const remote=savedRepo?'https://github.com/'+savedRepo:repository?.remote;
 const [pushStatus,setPushStatus]=useState('');
 async function pushBranch(){
  if(!project.githubPublishRepo||!confirm('Push the current branch to '+project.githubPublishRepo+'?'))return;
  setBusy(true);setPushStatus('');setError('');
  try{const result=await api('github/push','POST',{projectId:project.id,repository:project.githubPublishRepo});setPushStatus('Pushed '+result.branch+' to '+project.githubPublishRepo+'.');}
  catch(failure){setError(failure.message);}finally{setBusy(false);}
 }
 async function useOrigin(){
  setBusy(true);setError('');
  try{await api('projects/repository','PATCH',{id:project.id,repository:repository.remote,updateOrigin:false});await onProjectChanged();setNotice('Git origin saved as the GitHub destination.');}
  catch(failure){setError(failure.message);}finally{setBusy(false);}
 }
 const changedFiles=repository?.changes.items||overview?.recentFiles||[];
 const blocked=busy||loading;

 return <div className="page-pad project-overview">
  <button type="button" className="text-btn overview-back" onClick={onBack}><ArrowLeft size={15} aria-hidden="true"/>All projects</button>
  <header className="page-heading">
   <div><h1>{project.name}</h1>{project.description&&<p className="sub">{project.description}</p>}<p className="overview-path" title={project.path}>{project.path}</p></div>
   <div className="overview-controls">
    <button type="button" className="secondary" onClick={onViewFiles}><FolderOpen size={15}/> View files</button>
    <button type="button" className="secondary" onClick={onEdit}><Pencil size={15}/> Rename / edit</button>
    {project.kind!=='self'&&<button type="button" className="secondary" onClick={onArchive}><FolderClosed size={15}/> Archive</button>}
     <button type="button" className="secondary" onClick={onDelete}><Trash2 size={15}/> Remove project</button>
    <button type="button" className="secondary" onClick={()=>refresh(key=>key+1)} disabled={blocked}><RefreshCw size={15} aria-hidden="true"/>Refresh</button>
    <button type="button" className="primary" onClick={onNewSession}><Plus size={15} aria-hidden="true"/>New session</button>
   </div>
  </header>
  {error&&<p className="overview-feedback" role="alert">{error}</p>}
  {notice&&<p className="overview-feedback" role="status">{notice}</p>}
  {pushStatus&&<p className="overview-feedback" role="status">{pushStatus}</p>}
  <div className="overview-stats">
   <div><span>Total sessions</span><b>{currentSessions.length}</b></div>
   <div><span>Running sessions</span><b>{currentSessions.filter(session=>session.status==='running').length}</b></div>
   <div><span>Git branch</span><b>{repository?.branch||(loading?'…':'—')}</b></div>
  </div>
  {loading&&!overview&&<p role="status" className="sub">Loading project overview…</p>}
  {overview&&<>
   <ProjectMemory key={project.id} projectId={project.id} memory={overview.memory} api={api} onChange={memory=>setOverview(current=>({...current,memory}))}/>
   <div className="overview-columns">
    <Section title="Recent sessions" icon={MessageSquare}>
     {currentSessions.length?<ul className="overview-list">{currentSessions.slice(0,6).map(session=><li key={session.id}>
      <button type="button" className="overview-file-link" onClick={()=>onSelectSession(session)}>{session.title}</button><small>{session.status}</small>
     </li>)}</ul>:<p className="overview-empty sub">No sessions yet.</p>}
    </Section>
    <Section title="Git repository" icon={GitBranch} controls={<button type="button" className="secondary" onClick={()=>{setRepoValue(project.githubPublishRepo||'');setUpdateOrigin(!!repository?.root);setRepoEditing(!repoEditing);setError('');}}>{project.githubPublishRepo?'Change GitHub repo':'Add GitHub repo'}</button>}>
     <GitHubCredentials api={api}/>
     {!project.githubPublishRepo&&savedRepo&&<button type="button" className="primary" disabled={busy} onClick={async()=>{setBusy(true);try{await api('projects/repository','PATCH',{id:project.id,repository:savedRepo,updateOrigin:false});await onProjectChanged();setNotice('Publish destination saved.');}catch(failure){setError(failure.message);}finally{setBusy(false);}}}>Use saved repository for publishing</button>}
     {!project.githubPublishRepo&&repository?.remote&&/github\.com[/:]/i.test(repository.remote)&&<button type="button" className="primary" disabled={busy} onClick={useOrigin}>Use Git origin for GitHub</button>}
     {project.githubPublishRepo&&<button type="button" className="primary" disabled={busy} onClick={pushBranch}>{busy?'Pushing…':'Push current branch'}</button>}
     {repoEditing&&<form className="overview-form" onSubmit={async event=>{
      event.preventDefault();setBusy(true);setError('');setNotice('');
      try{await api('projects/repository','PATCH',{id:project.id,repository:repoValue.trim(),updateOrigin:!!repoValue.trim()&&updateOrigin});await onProjectChanged();setRepoEditing(false);setNotice('GitHub repository updated.');refresh(key=>key+1);}
      catch(failure){setError(failure.message);}finally{setBusy(false);}
     }}>
      <label>GitHub repository<input value={repoValue} onChange={event=>setRepoValue(event.target.value)} placeholder="https://github.com/owner/repository"/></label>
      {repository?.remote&&/github\.com[/:]/i.test(repository.remote)&&<button type="button" className="secondary" onClick={()=>setRepoValue(repository.remote)}>Use existing Git origin</button>}
      {repository?.root&&<label className="repo-checkbox"><input type="checkbox" checked={updateOrigin} onChange={event=>setUpdateOrigin(event.target.checked)}/> Update local Git origin</label>}
      <p className="sub">Clear the field to remove the Workbench link. The local Git origin will be kept.</p>
      <div className="overview-controls"><button className="primary" disabled={busy}>Save repository</button><button type="button" className="secondary" onClick={()=>setRepoEditing(false)}>Cancel</button></div>
     </form>}
     {repository||remote?<div className="overview-repository">
      {repository&&<p><GitBranch size={14} aria-hidden="true"/>{repository.branch}</p>}
      {remote&&<a href={remote} target="_blank" rel="noopener noreferrer">{remote.replace(/^https?:\/\//,'')}</a>}
      {!remote&&<p className="sub">No web remote configured.</p>}
      {repository?.remote&&remote!==repository.remote&&<p className="sub">Local origin <a href={repository.remote} target="_blank" rel="noopener noreferrer">{repository.remote}</a></p>}
     </div>:<p className="overview-empty sub">This project has no Git repository.</p>}
    </Section>
   </div>
   <Section title="Recent changes" icon={GitCommitHorizontal}>
    <div className="overview-change-columns">
     <div><h3>{repository?'Working tree':'Recently modified files'}</h3>
      {changedFiles.length?<ul className="overview-list">{changedFiles.map(item=><li key={item.path+':'+(item.status||'')}>
       {item.removed?<span>{item.path}</span>:<FileLink path={item.path} onOpen={onOpenFile}/>}
       <small>{item.status?changes[item.status.trim().at(-1)]||item.status:dateLabel(item.updated)}</small>
      </li>)}</ul>:<p className="overview-empty sub">{repository?'Working tree is clean.':'No project files found.'}</p>}
      {repository?.changes.total>changedFiles.length&&<p className="overview-empty sub">Showing {changedFiles.length} of {repository.changes.total} changes.</p>}
     </div>
     {repository&&<div><h3>Recent commits</h3>
      {repository.commits.length?<ul className="overview-list">{repository.commits.map(commit=><li key={commit.id}>
       <span>{commit.subject||'Untitled commit'}</span><small><code>{commit.id}</code> · {dateLabel(commit.date)}</small>
      </li>)}</ul>:<p className="overview-empty sub">No commits yet.</p>}
     </div>}
    </div>
   </Section>
   <Section title="README" icon={BookOpen} className={'github-readme-frame github-frame-'+readmeTheme} controls={<div className="readme-controls">
    {readme&&<FileLink path={readme.path} onOpen={onOpenFile}/>}
    <select aria-label="GitHub README appearance" value={readmeTheme} onChange={event=>changeReadmeTheme(event.target.value)}><option value="dark">GitHub Dark</option><option value="light">GitHub Light</option></select>
   </div>}>
    {readme?(readme.markdown?<MarkdownPreview file={readme.path} content={readme.content} projectId={project.id} onOpen={onOpenFile} github theme={readmeTheme}/>:<pre className="overview-pre">{readme.content}</pre>):<p className="overview-empty sub">No README found.</p>}
    {readme?.truncated&&<p className="overview-empty sub">Showing the first 500 KiB.</p>}
   </Section>
   <div className="overview-columns overview-context-columns">
    <Section title="Project rules" icon={BookOpen}>
     <form className="overview-form" onSubmit={async event=>{event.preventDefault();if(ruleDraft&&await mutate('rules',{rules:ruleDraft.value,base:ruleDraft.base},'Project rules saved.'))setRuleDraft(null);}}>
      <label>Rules for project agents<textarea value={ruleDraft?.value??context.rules} maxLength={16000} rows={6} onChange={event=>setRuleDraft({value:event.target.value,base:ruleDraft?.base??context.rules})}/></label>
      <div className="overview-controls"><button type="submit" className="primary" disabled={blocked||!ruleDraft||ruleDraft.value===context.rules}>Save rules</button>{ruleDraft&&<button type="button" className="secondary" disabled={blocked} onClick={()=>setRuleDraft(null)}>Discard draft</button>}</div>
     </form>
     {overview.rules.length>0&&<div className="overview-rule-files"><h3>Rules from the project folder</h3>{overview.rules.map(rule=><details key={rule.path}><summary>{rule.path}</summary>
      {rule.markdown?<MarkdownPreview file={rule.path} content={rule.content} projectId={project.id} onOpen={onOpenFile}/>:<pre className="overview-pre">{rule.content}</pre>}
      <FileLink path={rule.path} onOpen={onOpenFile}>Open source</FileLink>
     </details>)}</div>}
    </Section>
    <Section title="Extra project context" icon={FileText}>
     <form className="overview-form" onSubmit={async event=>{event.preventDefault();if(filePath.trim()&&await mutate('link',{path:filePath},'Project file added to context.'))setFilePath('');}}>
      <p className="sub">Project agents receive text context and can open attached documents from their file paths.</p>
      <label>Project file path<input list={fileListId} placeholder="docs/brief.md" value={filePath} onChange={event=>setFilePath(event.target.value)}/></label>
      <datalist id={fileListId}>{overview.files.map(file=><option value={file} key={file}/>)}</datalist>
      <div className="overview-controls"><button type="submit" className="secondary" disabled={blocked||!filePath.trim()}>Add project file</button><button type="button" className="secondary" disabled={blocked} onClick={()=>uploadInput.current?.click()}><Upload size={15} aria-hidden="true"/>Upload files</button></div>
      <input ref={uploadInput} type="file" hidden multiple accept={attachmentTypes} aria-label="Upload project context files" onChange={upload}/>
     </form>
     {context.files.length?<ul className="overview-list">{context.files.map(entry=><li key={entry.id}>
      <span>{entry.path?<FileLink path={entry.path} onOpen={onOpenFile}/>:<a href={'/api/projects/context/file?'+new URLSearchParams({project:project.id,file:entry.id})}>{entry.name}</a>}<small>{entry.path?'Project file':'Upload'} · {Math.max(1,Math.round(entry.size/1024))} KB</small></span>
      <button type="button" className="text-btn" aria-label={'Remove '+entry.name+' from context'} disabled={blocked} onClick={()=>mutate('remove',{fileId:entry.id},'Context file removed.')}>Remove</button>
     </li>)}</ul>:<p className="overview-empty sub">No extra context files.</p>}
    </Section>
   </div>
  </>}
 </div>;
}
