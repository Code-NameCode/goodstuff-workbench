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
 const [appearanceType,setAppearanceType]=useState(initial?.appearance?.type||'default'),[color,setColor]=useState(initial?.appearance?.color||'#10b981'),[imageData,setImageData]=useState(null);
 const [source,setSource]=useState(window.workbenchDesktop?'local':'new'),[browsing,setBrowsing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [inspection,setInspection]=useState(null);
 async function inspect(){
  setError('');setInspection(null);
  try{setInspection(await api('projects/inspect','POST',{path}));}
  catch(failure){setError(failure.message);}
 }
 async function browse(){
  setError('');
  try{
   if(window.workbenchDesktop?.chooseProjectFolder){const result=await window.workbenchDesktop.chooseProjectFolder(path);if(result)setPath(result);}
   else setBrowsing(true);
  }catch(failure){setError(failure.message);}
 }
 async function save(event){
  event.preventDefault();setBusy(true);setError('');
  try{
   if(appearanceType==='image'&&!imageData&&initial?.appearance?.type!=='image')throw Error('Choose a project image');
   const appearance=appearanceType==='image'?(imageData?{type:'image',dataUrl:imageData}:undefined):appearanceType==='color'?{type:'color',color}:{type:'default'};
   await submit({name,path:initial?undefined:path,description,githubRepository:repository,source:initial?undefined:source,appearance});
  }
  catch(failure){setError(failure.message);}
  finally{setBusy(false);}
 }
 return <form className="project-form" onSubmit={save}>
  <label>Project name<input required value={name} onChange={event=>setName(event.target.value)} placeholder="e.g. Website Studio"/></label>
  {!initial&&<label>Project source<select value={source} onChange={event=>{setSource(event.target.value);setPath('');setBrowsing(false);}}>
   {window.workbenchDesktop&&<option value="local">Existing local folder</option>}<option value="github">Clone from GitHub</option><option value="new">Create an empty folder</option>
  </select></label>}
  {!initial&&source!=='new'&&<>
   <label>{source==='github'?'Destination parent folder (optional)':'Local folder'}<span className="folder-location">
    <input required={source==='local'} value={path} onChange={event=>{setPath(event.target.value);setInspection(null);}} placeholder={source==='github'?'Default projects folder':'Choose a folder path'}/>
    {window.workbenchDesktop&&<button type="button" className="secondary" onClick={browse}><FolderOpen size={16}/> Browse</button>}
   </span></label>
   {browsing&&<FolderBrowser api={api} initial={path} onCancel={()=>setBrowsing(false)} onSelect={folder=>{setPath(folder);setBrowsing(false);}}/>}
   {source==='local'&&<button type="button" className="secondary" disabled={!path.trim()} onClick={()=>void inspect()}>Inspect project folder</button>}
   {source==='local'&&inspection&&<div role="status"><p>Detected {inspection.frameworks.join(', ')||'No recognized framework'} · {inspection.git?'Git repository':'No Git repository'}</p><p>Scripts {inspection.scripts.join(', ')||'None found'}</p></div>}
  </>}
  <label>Description<input value={description} onChange={event=>setDescription(event.target.value)}/></label>
  {(initial||source==='github'||source==='new'||source==='local')&&<label>GitHub repository {(!initial&&source==='github')?'':'(optional)'}
   <input required={!initial&&source==='github'} value={repository} onChange={event=>setRepository(event.target.value)} placeholder="https://github.com/owner/repository"/>
  </label>}
  <label>Project icon<select aria-label="Project icon" value={appearanceType} onChange={event=>setAppearanceType(event.target.value)}><option value="default">Default folder</option><option value="color">Colored folder</option><option value="image">Logo or photo</option></select></label>
  {appearanceType==='color'&&<label>Folder color<input type="color" value={color} onChange={event=>setColor(event.target.value)}/></label>}
  {appearanceType==='image'&&<label>Logo or photo (PNG, JPEG, WebP, or GIF; up to 500 KB)<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={async event=>{
   const file=event.target.files?.[0];if(!file)return;
   if(file.size>500_000){setError('Project image must be 500 KB or smaller');return;}
   try{const value=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not read image'));reader.readAsDataURL(file);});setImageData(value);setError('');}catch(failure){setError(failure.message);}
  }}/>{(imageData||initial?.appearance?.type==='image')&&<img className="project-logo-preview" src={imageData||'/api/projects/logo?id='+encodeURIComponent(initial.id)+'&v='+encodeURIComponent(initial.appearance.version||0)} alt="Project icon preview"/>}</label>}
  {error&&<p role="alert" className="project-form-error">{error}</p>}
  <button className="primary" disabled={busy||browsing}>{busy?(source==='github'?'Cloning…':'Saving…'):initial?'Save changes':'Create project'}</button>
 </form>;
}
