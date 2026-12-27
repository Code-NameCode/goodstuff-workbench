import React,{useEffect,useState} from 'react';
import {ArrowUp,Folder,FolderOpen} from 'lucide-react';

function FolderBrowser({api,initial,onSelect,onCancel}){
 const [location,setLocation]=useState(initial||''),[typed,setTyped]=useState(initial||'');
 const [listing,setListing]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 useEffect(()=>{
  let live=true;setLoading(true);setError('');
  api('projects/folders?path='+encodeURIComponent(location)).then(result=>{if(live){setListing(result);setTyped(result.path);}})
   .catch(failure=>{if(live){setListing(null);setError(failure.message);}}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[api,location]);
 function navigate(path){setTyped(path);setLocation(path);}
 return <div className="folder-browser" aria-label="Browse local folders">
  <div className="folder-location"><input aria-label="Folder location" value={typed} onChange={event=>setTyped(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();navigate(typed);}}}/>
   <button type="button" className="secondary" onClick={()=>navigate(typed)}>Go</button>
   <button type="button" className="secondary" disabled={!listing?.parent||loading} onClick={()=>navigate(listing.parent)} aria-label="Parent folder"><ArrowUp size={15}/></button></div>
  {error&&<p role="alert">{error}</p>}
  <div className="folder-entries">{loading?<p>Loading folders…</p>:listing?.folders.length?listing.folders.map(folder=><button type="button" key={folder.path} onClick={()=>navigate(folder.path)}><Folder size={15}/>{folder.name}</button>):<p>No subfolders.</p>}</div>
  <div className="folder-location"><button type="button" className="secondary" onClick={onCancel}>Cancel</button><button type="button" className="primary" disabled={!listing?.path||loading} onClick={()=>onSelect(listing.path)}>Select folder</button></div>
 </div>;
}

export default function ProjectForm({submit,initial,api}){
 const [name,setName]=useState(initial?.name||''),[path,setPath]=useState(initial?.path||'');
 const [description,setDescription]=useState(initial?.description||''),[repository,setRepository]=useState(initial?.githubPublishRepo||'');
 const [source,setSource]=useState('local'),[browsing,setBrowsing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function browse(){
  setError('');
  try{
   if(window.workbenchDesktop?.chooseProjectFolder){const result=await window.workbenchDesktop.chooseProjectFolder(path);if(result)setPath(result);}
   else setBrowsing(true);
  }catch(failure){setError(failure.message);}
 }
 async function save(event){
  event.preventDefault();setBusy(true);setError('');
  try{await submit({name,path:initial?undefined:path,description,githubRepository:repository,source:initial?undefined:source});}
  catch(failure){setError(failure.message);}
  finally{setBusy(false);}
 }
 return <form className="project-form" onSubmit={save}>
  <label>Project name<input required value={name} onChange={event=>setName(event.target.value)} placeholder="e.g. Website Studio"/></label>
  {!initial&&<label>Project source<select value={source} onChange={event=>{setSource(event.target.value);setPath('');setBrowsing(false);}}>
   <option value="local">Existing local folder</option><option value="github">Clone from GitHub</option><option value="new">Create an empty folder</option>
  </select></label>}
  {!initial&&source!=='new'&&<>
   <label>{source==='github'?'Destination parent folder (optional)':'Local folder'}<span className="folder-location">
    <input required={source==='local'} value={path} onChange={event=>setPath(event.target.value)} placeholder={source==='github'?'Default projects folder':'Choose a folder path'}/>
    <button type="button" className="secondary" onClick={browse}><FolderOpen size={16}/> Browse</button>
   </span></label>
   {browsing&&<FolderBrowser api={api} initial={path} onCancel={()=>setBrowsing(false)} onSelect={folder=>{setPath(folder);setBrowsing(false);}}/>}
  </>}
  <label>Description<input value={description} onChange={event=>setDescription(event.target.value)}/></label>
  {(initial||source==='github'||source==='new'||source==='local')&&<label>GitHub repository {(!initial&&source==='github')?'':'(optional)'}
   <input required={!initial&&source==='github'} value={repository} onChange={event=>setRepository(event.target.value)} placeholder="https://github.com/owner/repository"/>
  </label>}
  {error&&<p role="alert" className="project-form-error">{error}</p>}
  <button className="primary" disabled={busy||browsing}>{busy?(source==='github'?'Cloning…':'Saving…'):initial?'Save changes':'Create project'}</button>
 </form>;
}
