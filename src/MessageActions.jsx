import React,{useEffect,useState} from 'react';
import {Check,Copy,Download,Square,Volume2} from 'lucide-react';
import {marked} from 'marked';

function spokenText(markdown){
 const template=document.createElement('template');
 template.innerHTML=marked.parse(markdown);
 return template.content.textContent.trim();
}
export default function MessageActions({message,title,fail}){
 const [copied,setCopied]=useState(false),[reading,setReading]=useState(false);
 const [speech,setSpeech]=useState(null);
 const assistant=message.role==='assistant';
 useEffect(()=>{
  if(!copied)return;
  const timer=setTimeout(()=>setCopied(false),1500);
  return ()=>clearTimeout(timer);
 },[copied]);
 useEffect(()=>()=>{if(speech)window.speechSynthesis?.cancel();},[speech]);
 if(!message.text||(!assistant&&message.role!=='user'))return null;
 async function copy(){
  try{await navigator.clipboard.writeText(message.text);setCopied(true);}
  catch{fail(Error('Could not copy the message'));}
 }
 async function download(){
  const safeTitle=(title||'Agent response').replace(/[^\p{L}\p{N}\s_-]/gu,'').trim().slice(0,70)||'Agent response';
  if(window.workbenchDesktop?.saveMarkdown){
   try{await window.workbenchDesktop.saveMarkdown(safeTitle+'.md',message.text);}
   catch{fail(Error('Could not save the Markdown file'));}
   return;
  }
  const url=URL.createObjectURL(new Blob([message.text],{type:'text/markdown;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download=safeTitle+'.md';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 async function read(){
  const desktop=window.workbenchDesktop;
  if(desktop?.speakText){
   if(reading){desktop.stopSpeaking();setReading(false);return;}
   setReading(true);
   try{await desktop.speakText(spokenText(message.text));}
   catch{fail(Error('Could not read this response aloud'));}
   finally{setReading(false);}
   return;
  }
  if(!window.speechSynthesis){fail(Error('Read aloud is unavailable on this device'));return;}
  if(reading){window.speechSynthesis.cancel();setReading(false);return;}
  const utterance=new SpeechSynthesisUtterance(spokenText(message.text));
  utterance.onend=()=>setReading(false);
  utterance.onerror=event=>{setReading(false);if(!['canceled','interrupted'].includes(event.error))fail(Error('Could not read this response aloud'));};
  window.speechSynthesis.cancel();
  setSpeech(utterance);
  setReading(true);
  window.speechSynthesis.speak(utterance);
 }
 return <div className="message-actions" aria-label="Message actions">
  <button type="button" className="icon-btn" aria-label={copied?'Copied':'Copy message'} title={copied?'Copied':'Copy'} onClick={copy}>{copied?<Check/>:<Copy/>}</button>
  {assistant&&<>
   <button type="button" className="icon-btn" aria-label="Download as Markdown" title="Download as Markdown" onClick={download}><Download/></button>
   <button type="button" className="icon-btn" aria-label={reading?'Stop reading':'Read aloud'} title={reading?'Stop reading':'Read aloud'} onClick={read}>{reading?<Square/>:<Volume2/>}</button>
  </>}
 </div>;
}
