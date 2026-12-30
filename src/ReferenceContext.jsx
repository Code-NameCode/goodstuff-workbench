import React,{createContext,useContext,useState,useEffect,useRef} from 'react';
import {AtSign,FileCode,FileDiff,Globe,Mail,FileText,Link2,X,ArrowUpRight} from 'lucide-react';
export const REF_MIME='application/x-workbench-reference+json';
export const ReferenceContext=createContext(null);
export function useReferences(){return useContext(ReferenceContext)}
const icons={file:FileCode,diff:FileDiff,browser:Globe,email:Mail,pdf:FileText,artifact:FileText,event:Link2};
export function RefIcon({kind,size=15}){const Icon=icons[kind]||AtSign;return <Icon size={size}/>}
export function dragReference(e,reference){e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData(REF_MIME,JSON.stringify(reference));e.dataTransfer.setData('text/plain',reference.title||'Workspace reference');}
export function ReferenceChip({reference,remove,compact=false}){
 const bus=useReferences();
 return <span className={'reference-chip '+(compact?'compact':'')} draggable onDragStart={e=>dragReference(e,reference)} title={reference.title}>
  <button type="button" onClick={()=>remove?bus.open(reference):bus.attach(reference)}><RefIcon kind={reference.kind}/><span>{reference.title}</span></button>
  {remove&&<button type="button" aria-label={'Remove '+reference.title} onClick={remove}><X size={13}/></button>}
 </span>
}
export function ReferenceButton({draft,children='Send to agent',short=false}) {
 const bus=useReferences();
 return <button type="button" className="ref-button" title="Send selection to agent · drag to composer" draggable onDragStart={e=>dragReference(e,draft)} onContextMenu={e=>bus.menu(e,draft)} onClick={()=>bus.publish(draft).catch(()=>{})}><AtSign size={14}/>{!short&&children}</button>;
}
export function ReferenceMenu({menu,close}){
 const bus=useReferences(),ref=useRef(null);
 useEffect(()=>{if(!menu)return;ref.current?.focus();const cancel=e=>{if(e.key==='Escape')close()};window.addEventListener('keydown',cancel);return()=>window.removeEventListener('keydown',cancel)},[menu]);
 if(!menu)return null;
 return <><div className="context-dismiss" onMouseDown={close}/><div className="reference-menu" role="menu" style={{left:Math.min(menu.x,window.innerWidth-224),top:Math.min(menu.y,window.innerHeight-110)}}><button ref={ref} role="menuitem" onClick={()=>{bus.publish(menu.draft).catch(()=>{});close()}}><AtSign size={16}/>Send to Agent</button><button role="menuitem" onClick={()=>{bus.publish(menu.draft,false).catch(()=>{});close()}}><Link2 size={16}/>Save reference</button></div></>
}
export function selectionDraft({projectId,kind='file',path,startLine,endLine,text,title,locator={}}){
 const wholeFileExcerpt=path&&!startLine&&['file','artifact'].includes(kind)&&text?.length>80000;
 return {projectId,kind,title:title||path+(startLine?' · L'+startLine+(endLine!==startLine?'–'+endLine:''):''),locator:{...locator,...(path?{path}:{}),...(startLine?{startLine,endLine}:{}),...(wholeFileExcerpt?{excerpt:true}:{})},
  text:wholeFileExcerpt?'Excerpt:\n'+text.slice(0,7500):text};
}
