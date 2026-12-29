import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import './library-modal.css';

export default function LibraryModal({title,onClose,children}){
 const dialog=useRef(null),content=useRef(null),leaving=useRef(false),closeRef=useRef(onClose),token=useRef(`library-${Math.random().toString(36).slice(2)}`);
 closeRef.current=onClose;
 function close(){
  if(history.state?.libraryModal===token.current){leaving.current=true;history.back();}
  closeRef.current();
 }
 useEffect(()=>{
  const element=dialog.current,previous=document.activeElement,id=token.current;
  element.showModal();
  history.pushState({...history.state,libraryModal:id},'');
  function pop(){if(history.state?.libraryModal!==id)closeRef.current();}
  function nativeBack(event){event.preventDefault();close();}
  window.addEventListener('popstate',pop);
  window.addEventListener('goodstuff-modal-back',nativeBack);
  return()=>{
   window.removeEventListener('popstate',pop);window.removeEventListener('goodstuff-modal-back',nativeBack);
   element.close();
   if(!leaving.current&&history.state?.libraryModal===id)history.back();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[]);
 useEffect(()=>{if(content.current)content.current.scrollTop=0;},[title]);
 return createPortal(<dialog ref={dialog} className="library-modal" aria-label={title} onCancel={e=>{e.preventDefault();close();}}>
  <header className="library-modal-header"><strong>{title}</strong><button type="button" onClick={close}><X size={18}/> Close</button></header>
  <div className="library-modal-content" ref={content}>{children}</div>
 </dialog>,document.body);
}
