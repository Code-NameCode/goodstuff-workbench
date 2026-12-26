import React,{useEffect,useRef,useState} from 'react';
import {Maximize,Minimize} from 'lucide-react';

export default function FullscreenPreview({title,className,dialog=false,active=true,onExpandedChange,header,children}){
 const [expanded,setExpanded]=useState(false);
 const preview=useRef(null),button=useRef(null),requested=useRef(false);

 function exit(){
  requested.current=false;
  setExpanded(false);
  if(preview.current&&document.fullscreenElement===preview.current)document.exitFullscreen().catch(()=>{});
 }

 function toggle(){
  if(expanded){exit();return;}
  const element=preview.current;
  requested.current=true;
  setExpanded(true);
  if(document.fullscreenEnabled&&element.requestFullscreen){
   element.requestFullscreen().then(()=>{
    if(!requested.current&&document.fullscreenElement===element)document.exitFullscreen().catch(()=>{});
   }).catch(()=>{});
  }
 }

 useEffect(()=>{if(!active&&expanded)exit();},[active,expanded]);
 useEffect(()=>{
  if(!expanded)return;
  onExpandedChange?.(true);
  const element=preview.current;
  let native=document.fullscreenElement===element;
  function changed(){
   if(document.fullscreenElement===element)native=true;
   else if(native)exit();
  }
  function escape(event){
   if(event.key!=='Escape')return;
   event.preventDefault();event.stopImmediatePropagation();exit();
  }
  function keepFocus(event){if(!element.contains(event.target))button.current?.focus({preventScroll:true});}
  document.addEventListener('fullscreenchange',changed);
  window.addEventListener('keydown',escape,true);
  document.addEventListener('focusin',keepFocus);
  button.current?.focus({preventScroll:true});
  return()=>{
   requested.current=false;
   document.removeEventListener('fullscreenchange',changed);
   window.removeEventListener('keydown',escape,true);
   document.removeEventListener('focusin',keepFocus);
   onExpandedChange?.(false);
  };
 },[expanded,onExpandedChange]);

 const Icon=expanded?Minimize:Maximize;
 const control=<button ref={button} type="button" className="secondary fullscreen-preview-toggle" onClick={toggle}><Icon size={15} aria-hidden="true"/>{expanded?'Exit full screen':'Full screen'}</button>;
 return <section ref={preview} className={className+(expanded?' preview-fullscreen':'')} role={expanded||dialog?'dialog':undefined} aria-modal={expanded||dialog?true:undefined} aria-label={title} onMouseDown={dialog?event=>event.stopPropagation():undefined}>
  {header(control)}
  {children}
 </section>;
}
