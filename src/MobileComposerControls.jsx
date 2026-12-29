import React,{useEffect,useRef,useState} from 'react';
import {Plus,Camera,Image,FileUp,FolderOpen,Plug,MessageSquare,Bot,BookOpen,Sparkles,ChevronRight,ArrowLeft,Search} from 'lucide-react';
import './mobile-composer.css';
import {attachmentTypes} from './uploads.js';
import MobileDialog from './MobileDialog.jsx';

async function preparePhoto(file,limit){
 const extension=file.name.split('.').at(-1).toLowerCase();
 const convert=/^(heic|heif)$/i.test(extension)||/^image\/(heic|heif)$/i.test(file.type);
 const compress=/^(jpe?g|png|webp)$/i.test(extension)||/^image\/(jpeg|png|webp)$/i.test(file.type);
 if(!convert&&(!compress||file.size<=limit))return file;
 const url=URL.createObjectURL(file);
 try{
  const image=new window.Image();image.src=url;await image.decode();
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
  let width=Math.max(1,Math.round(image.naturalWidth*scale)),height=Math.max(1,Math.round(image.naturalHeight*scale));
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Could not prepare photo');
  for(let attempt=0;attempt<8;attempt++){
   canvas.width=width;canvas.height=height;ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(image,0,0,width,height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',Math.max(.45,.85-attempt*.06)));
   if(blob&&blob.size<=limit)return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
   width=Math.max(1,Math.round(width*.8));height=Math.max(1,Math.round(height*.8));
  }
  throw Error('Photo is too large to attach');
 }finally{URL.revokeObjectURL(url);}
}

const librarySections=[['reports','Reports'],['templates','Templates'],['prompts','Prompt Library'],['council','Counsel Advice'],['designs','DESIGN.md'],['extras','Extras']];
export function MobileAttachMenu({onFiles,onError,onProject,onConnections,onImages,loadItems,onSelect,connections=[],sections=librarySections,photoLimit=1500000,disabled=false,accept=attachmentTypes}){
 const [open,setOpen]=useState(false),root=useRef(null),camera=useRef(null),photos=useRef(null),files=useRef(null),trigger=useRef(null);
 const [view,setView]=useState(null),[items,setItems]=useState([]),[query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  if(!view)return;
  let live=true;setItems([]);setQuery('');setError('');setBusy(false);
  if(view.kind==='library-sections')return;
  setBusy(true);Promise.resolve().then(()=>loadItems(view)).then(result=>{if(live)setItems(Array.isArray(result)?result:[]);}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setBusy(false);});
  return()=>{live=false;};
 },[view]);
 function show(next){setOpen(false);setView(next);}
 async function select(item){setBusy(true);setError('');try{await onSelect(view,item);setView(null);}catch(e){setError(e.message);}finally{setBusy(false);}}
 useEffect(()=>{
  if(!open)return;
  const outside=e=>{if(!root.current?.contains(e.target))setOpen(false);};
  const escape=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  const back=e=>{e.preventDefault();setOpen(false);};
  window.addEventListener('goodstuff-modal-back',back);
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('goodstuff-modal-back',back);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 function pick(ref){setOpen(false);ref.current?.click();}
 async function changed(e){const list=Array.from(e.target.files||[]);e.target.value='';if(!list.length)return;
  try{
   if(list.length>12)throw Error('Attach up to 12 files at a time.');
   const prepared=[];for(const file of list)prepared.push(await preparePhoto(file,photoLimit));
   onFiles(prepared);
  }catch(error){onError?.(error);}
 }
 return <div className="mobile-attach" ref={root}>
  <button ref={trigger} type="button" className="mobile-attach-trigger" aria-label="Add attachment" aria-expanded={open} disabled={disabled} onPointerDown={e=>{if(document.activeElement?.matches('textarea'))e.preventDefault();}} onClick={()=>setOpen(v=>!v)}><Plus size={23}/></button>
  <input hidden type="file" accept="image/*" capture="environment" ref={camera} onChange={changed}/>
  <input hidden type="file" accept="image/*" multiple ref={photos} onChange={changed}/>
  <input hidden type="file" multiple ref={files} accept={accept} onChange={changed}/>
  {open&&<div className="mobile-attach-menu" aria-label="Add to message">
   <small>Add to message</small>
   {[[Camera,'Camera',()=>pick(camera)],[Image,'Photos',()=>pick(photos)],[FileUp,'Files',()=>pick(files)],[FolderOpen,'Work in a project',()=>{setOpen(false);onProject?.();},!!onProject],[Sparkles,'Generate image',()=>{setOpen(false);onImages?.();},!!onImages],[Sparkles,'Skills',()=>show({kind:'skills',title:'Skills'}),!!loadItems],[BookOpen,'Library',()=>show({kind:'library-sections',title:'Library'}),!!loadItems],[Plug,'Connectors',()=>{setOpen(false);onConnections?.();},!!onConnections]].filter(([, , ,enabled])=>enabled!==false).map(([Icon,label,click])=><button key={label} type="button" onPointerDown={e=>{if(document.activeElement?.matches('textarea'))e.preventDefault();}} onClick={click}><Icon size={20}/><span>{label}</span>{['Skills','Library'].includes(label)&&<ChevronRight size={16}/>}</button>)}
   {connections.some(c=>c.connected)&&<small>Connected plugins</small>}{connections.filter(c=>c.connected).map(c=><button type="button" key={c.id} onClick={()=>show({kind:'connection',id:c.id,title:c.name})}><Plug size={20}/><span>{c.name}</span><ChevronRight size={16}/></button>)}
  </div>}
  {view&&<MobileDialog title={view.title} onClose={()=>setView(null)}>
   {view.kind==='library-sections'?<div className="mobile-add-results">{sections.map(([id,title])=><button type="button" key={id} onClick={()=>show({kind:'library',id,title})}><BookOpen size={19}/><span>{title}</span><ChevronRight size={16}/></button>)}</div>:<>
    {view.kind==='library'&&<button type="button" className="mobile-add-back" onClick={()=>show({kind:'library-sections',title:'Library'})}><ArrowLeft size={16}/> Library</button>}
    <label className="mobile-add-search"><Search size={17}/><input aria-label="Search items" placeholder="Search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <div className="mobile-add-results">{items.filter(item=>(item.title||item.name||'').toLowerCase().includes(query.toLowerCase())).map(item=><button type="button" key={item.id||item.name} disabled={busy} onClick={()=>select(item)}><span><b>{item.title||item.name}</b>{item.description&&<small>{item.description}</small>}</span><Plus size={17}/></button>)}{!busy&&!items.filter(item=>(item.title||item.name||'').toLowerCase().includes(query.toLowerCase())).length&&<p>Nothing to add here yet.</p>}</div>
   </>}{busy&&<p role="status">Loading…</p>}{error&&<p role="alert">{error}</p>}
  </MobileDialog>}
 </div>;
}

export function MobileShortcuts({active='Chat',onNavigate}){
 return <nav className="mobile-shortcuts" aria-label="Mobile shortcuts">
  {[[MessageSquare,'Chat'],[FolderOpen,'Projects'],[Bot,'Custom Agents'],[BookOpen,'Library']].map(([Icon,label])=>
   <button key={label} type="button" aria-label={label} aria-current={active===label?'page':undefined} onClick={()=>onNavigate(label)}><Icon size={21}/><span>{label}</span></button>)}
 </nav>;
}
