import React,{useState} from 'react';
import {FilePlus,FolderPlus,Pencil,Trash2,Upload} from 'lucide-react';
import FileTypeIcon from '../src/FileTypeIcon.jsx';

const filePath=file=>file.path||file.name;
const parent=path=>path.split('/').slice(0,-1).join('/');
const basename=path=>path.split('/').at(-1);
const within=(path,base)=>path===base||path.startsWith(base+'/');
export default function LocalFilesPanel({files,setFiles,projectId,storageKey,onAddToMessage}){
 const [selected,S]=useState(''),[folder,F]=useState(''),[operation,O]=useState(''),[name,N]=useState('');
 const [draft,D]=useState(''),[dirty,Q]=useState(false),[error,E]=useState('');
 const items=files.filter(f=>String(f.projectId||'')===projectId);
 const current=items.find(f=>filePath(f)===selected);
 function persist(next){try{localStorage.setItem(storageKey,JSON.stringify(next));setFiles(next);E('');return true;}catch{E('Device storage is full. Changes could not be saved.');return false;}}
 function canLeave(){return !dirty||confirm('Discard unsaved file changes?');}
 function choose(file){if(!canLeave())return;const path=filePath(file);S(path);D(file.content||'');Q(false);if(file.directory)F(path);else F(parent(path));O('');E('');}
 function goFolder(path){if(!canLeave())return;F(path);S('');D('');Q(false);O('');E('');}
 function start(action){if(!canLeave())return;O(action);N(action==='rename'?basename(selected):'');E('');}
 function submit(event){
  event.preventDefault();
  if(operation==='delete'){
   if(persist(files.filter(f=>String(f.projectId||'')!==projectId||!within(filePath(f),selected)))){F(parent(selected));S('');D('');Q(false);O('');}
   return;
  }
  const value=name.trim();
  if(!value||/[\\/\x00-\x1f]/.test(value)||value==='.'||value==='..'){E('Enter a single valid name.');return;}
  const base=operation==='rename'?parent(selected):folder;
  const path=base?base+'/'+value:value;
  if(items.some(f=>filePath(f)===path&&!(operation==='rename'&&path===selected))){E('An item with that name already exists.');return;}
  let next;
  if(operation==='rename'){
   next=files.map(f=>String(f.projectId||'')===projectId&&within(filePath(f),selected)?{...f,path:path+filePath(f).slice(selected.length),name:basename(path+filePath(f).slice(selected.length))}:f);
  }else{
   next=[...files,{projectId,path,name:value,directory:operation==='folder',content:''}];
  }
  if(!persist(next))return;
  S(path);F(operation==='folder'?path:parent(path));D(operation==='rename'?(current?.content||''):'');Q(false);O('');
 }
 function save(){
  if(!current||current.directory)return;
  if(draft.length>200_000){E('File exceeds the 200 KB text limit.');return;}
  if(persist(files.map(f=>String(f.projectId||'')===projectId&&filePath(f)===selected?{...f,content:draft}:f)))Q(false);
 }
 async function upload(event){
  const picked=[...event.target.files];event.target.value='';if(!canLeave())return;
  let next=[...files];
  for(const file of picked){
   if(file.size>200_000||(file.type&&!file.type.startsWith('text/')&&!['application/json','application/xml','application/javascript'].includes(file.type))){E(file.name+' is not a supported text file or exceeds 200 KB.');return;}
   const path=folder?folder+'/'+file.name:file.name;
   if(next.some(f=>String(f.projectId||'')===projectId&&filePath(f)===path)){E(file.name+' already exists.');return;}
   next.push({projectId,path,name:file.name,content:await file.text()});
  }
  if(persist(next)&&picked.length){const path=folder?folder+'/'+picked[0].name:picked[0].name;S(path);D(next.at(-picked.length).content);Q(false);}
 }
 const children=items.filter(f=>parent(filePath(f))===folder).sort((a,b)=>Number(!!b.directory)-Number(!!a.directory)||basename(filePath(a)).localeCompare(basename(filePath(b))));
 return <div className="panel-content local-files">
  <div className="local-file-actions">
   <button className="button secondary" onClick={()=>start('file')}><FilePlus size={15}/> New file</button>
   <button className="button secondary" onClick={()=>start('folder')}><FolderPlus size={15}/> New folder</button>
   <label className="button secondary upload-control"><Upload size={15}/> Upload<input type="file" multiple accept="text/*,.md,.json,.xml,.js,.jsx,.ts,.tsx,.yaml,.yml,.py,.java,.log" onChange={upload}/></label>
  </div>
  <button className="button secondary" onClick={()=>goFolder('')}>Files /</button>
  {folder&&<button className="button secondary" onClick={()=>goFolder(parent(folder))}>Up · {folder}</button>}
  {children.map(file=><button type="button" className="panel-item local-file-row" key={filePath(file)} aria-current={selected===filePath(file)} onClick={()=>choose(file)}><FileTypeIcon name={basename(filePath(file))} directory={file.directory}/>{basename(filePath(file))}</button>)}
  {!children.length&&<p className="muted">This folder is empty.</p>}
  {current&&<div className="local-file-actions"><button className="button secondary" onClick={()=>start('rename')}><Pencil size={15}/> Rename</button><button className="button secondary" onClick={()=>start('delete')}><Trash2 size={15}/> Delete</button></div>}
  {operation&&<form className="local-file-form" onSubmit={submit}>
   {operation==='delete'?<p>Delete {selected} and its contents permanently?</p>:<input aria-label="Item name" required value={name} onChange={e=>N(e.target.value)}/>}
   <button className="button secondary">{operation==='delete'?'Delete permanently':'Save'}</button>
   <button type="button" className="button secondary" onClick={()=>O('')}>Cancel</button>
  </form>}
  {error&&<p role="alert">{error}</p>}
  {current&&!current.directory&&<>
   <h2>{basename(selected)}</h2>
   <textarea aria-label="File contents" value={draft} onChange={e=>{D(e.target.value);Q(e.target.value!==(current.content||''));}}/>
   {dirty&&<button className="button secondary" onClick={save}>Save file</button>}
   <button className="button secondary" onClick={()=>onAddToMessage(draft)}>Add to message</button>
  </>}
 </div>;
}
