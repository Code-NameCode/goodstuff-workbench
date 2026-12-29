import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';

export default function MobileDialog({title,onClose,children}){
 const panel=useRef(null),closeRef=useRef(onClose);
 closeRef.current=onClose;
 useEffect(()=>{
  const previous=document.activeElement;
  const back=event=>{event.preventDefault();closeRef.current();};
  window.addEventListener('goodstuff-modal-back',back);
  panel.current?.focus({preventScroll:true});
  return()=>{window.removeEventListener('goodstuff-modal-back',back);if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 return createPortal(<div className="mobile-dialog-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section className="mobile-dialog-panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}}}>
   <header className="mobile-dialog-heading"><strong>{title}</strong><button type="button" aria-label="Close" onClick={onClose}><X size={21}/></button></header>
   {children}
  </section>
 </div>,document.body);
}
