import React,{useRef,useState} from 'react';
import {tabRegistry} from './registry.jsx';
export default function CustomTabPanel({tab,update,refresh}){
 const latest=useRef(tab),queue=useRef(Promise.resolve());
 if(tab.revision>=latest.current.revision)latest.current=tab;
 const [error,setError]=useState('');
 function operate(operations){
  const run=async()=>{
   setError('');
   try{const result=await update(latest.current,operations);latest.current=result;return true;}
   catch(e){setError(e.message);try{const records=await refresh();const current=records.find(t=>t.id===tab.id);if(current)latest.current=current;}catch{}return false;}
  };
  const pending=queue.current.then(run);queue.current=pending;return pending;
 }
 const Renderer=tabRegistry[tab.type]?.render;
 return <div className="custom-tab-panel">{error&&<p role="alert">{error} <button onClick={()=>setError('')}>Dismiss</button></p>}{Renderer&&<Renderer tab={tab} operate={operate}/>}</div>;
}
