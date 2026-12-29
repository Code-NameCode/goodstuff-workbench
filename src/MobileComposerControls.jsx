import React,{useEffect,useRef,useState} from 'react';
import {Plus,Camera,Image,FileUp,FolderOpen,Plug,MessageSquare,Bot,BookOpen,Sparkles} from 'lucide-react';
import './mobile-composer.css';

async function preparePhoto(file,limit){
 if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size<=limit)return file;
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

export function MobileAttachMenu({onFiles,onError,onProject,onConnections,onImages,photoLimit=1500000,disabled=false,accept=".txt,.md,.markdown,.html,.htm,.css,.js,.ts,.json,.csv,.py,.svg,.png,.jpg,.jpeg,.gif,.webp,.pdf,.docx,.xlsx"}){
 const [open,setOpen]=useState(false),root=useRef(null),camera=useRef(null),photos=useRef(null),files=useRef(null),trigger=useRef(null);
 useEffect(()=>{
  if(!open)return;
  const outside=e=>{if(!root.current?.contains(e.target))setOpen(false);};
  const escape=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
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
  <button ref={trigger} type="button" className="mobile-attach-trigger" aria-label="Add attachment" aria-expanded={open} disabled={disabled} onClick={()=>setOpen(v=>!v)}><Plus size={23}/></button>
  <input hidden type="file" accept="image/*" capture="environment" ref={camera} onChange={changed}/>
  <input hidden type="file" accept="image/*" multiple ref={photos} onChange={changed}/>
  <input hidden type="file" multiple ref={files} accept={accept} onChange={changed}/>
  {open&&<div className="mobile-attach-menu" aria-label="Add to message">
   {[[Camera,'Camera',()=>pick(camera)],[Image,'Photos',()=>pick(photos)],[FileUp,'Files',()=>pick(files)],[FolderOpen,'Project',()=>{setOpen(false);onProject?.();}],[Plug,'Connectors',()=>{setOpen(false);onConnections?.();}],[Sparkles,'Generate image',()=>{setOpen(false);onImages?.();}]].filter(([,label])=>label!=='Project'||onProject).filter(([,label])=>label!=='Connectors'||onConnections).filter(([,label])=>label!=='Generate image'||onImages).map(([Icon,label,click])=><button key={label} type="button" onClick={click}><Icon size={21}/>{label}</button>)}
  </div>}
 </div>;
}

export function MobileShortcuts({active='Chat',onNavigate}){
 return <nav className="mobile-shortcuts" aria-label="Mobile shortcuts">
  {[[MessageSquare,'Chat'],[FolderOpen,'Projects'],[Bot,'Custom Agents'],[BookOpen,'Library']].map(([Icon,label])=>
   <button key={label} type="button" aria-label={label} aria-current={active===label?'page':undefined} onClick={()=>onNavigate(label)}><Icon size={21}/><span>{label}</span></button>)}
 </nav>;
}
