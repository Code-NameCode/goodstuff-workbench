import React,{useEffect,useState} from 'react';
import {Check,Copy} from 'lucide-react';
import MessageClamp from '../src/MessageClamp.jsx';
import MessageTime from '../src/MessageTime.jsx';
import {MessageMarkdown} from '../src/DocumentPreview.jsx';

export default function UserMessage({text,at}){
 const [status,setStatus]=useState('');
 useEffect(()=>{
  if(!status)return;
  const timer=setTimeout(()=>setStatus(''),1800);
  return ()=>clearTimeout(timer);
 },[status]);
 async function copy(){
  try{await navigator.clipboard.writeText(text);setStatus('Copied');}
  catch{setStatus('Copy failed');}
 }
 return <>
  <div className="user-message-bubble">
   <div className="message-meta"><span>You</span><MessageTime at={at}/></div>
   <MessageClamp><MessageMarkdown text={text} user/></MessageClamp>
  </div>
  <div className="user-message-actions">
   <button type="button" className="button" aria-label={status==='Copied'?'Copied':'Copy message'} title={status||'Copy message'} onClick={copy}>{status==='Copied'?<Check size={15}/>:<Copy size={15}/>}</button>
   {status==='Copy failed'&&<span role="status">{status}</span>}
  </div>
 </>;
}
