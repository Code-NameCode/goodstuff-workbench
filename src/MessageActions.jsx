import React,{useEffect,useRef,useState} from 'react';
import {Check,Copy,Download,Square,Volume2} from 'lucide-react';
import {chooseSpeechVoice,speechSegments} from './read-aloud.mjs';

let activePlayback;
export default function MessageActions({message,title,fail}){
 const [copied,setCopied]=useState(false),[reading,setReading]=useState(false),[preparing,setPreparing]=useState(false);
 const playback=useRef(null);
 const assistant=message.role==='assistant';
 useEffect(()=>{
  if(!copied)return;
  const timer=setTimeout(()=>setCopied(false),1500);
  return ()=>clearTimeout(timer);
 },[copied]);
 useEffect(()=>()=>playback.current?.stop(),[]);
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
  if(playback.current){playback.current.stop();setReading(false);return;}
  const segments=speechSegments(message.text);
  if(!segments.length){fail(Error('This response has no prose to read aloud'));return;}
  activePlayback?.stop();
  const desktop=window.workbenchDesktop,synth=window.speechSynthesis;
  let cancelled=false, finishSegment, audio, audioUrl;
  function releaseAudio(){
   if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null;}
   if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}
  }
  const operation={stop(){
   cancelled=true;
   setPreparing(false);
   synth?.cancel();
   desktop?.stopSpeaking?.();
   releaseAudio();
   finishSegment?.(false);
   if(activePlayback===operation)activePlayback=null;
   if(playback.current===operation){playback.current=null;setReading(false);}
  }};
  activePlayback=operation;playback.current=operation;setReading(true);
  try{
   if(desktop?.synthesizeSpeech){
    // Generate the next passage while the current one is playing.
    setPreparing(true);
    let next=desktop.synthesizeSpeech(segments[0]);
    for(let i=0;i<segments.length&&!cancelled;i++){
     const wav=await next;
     if(cancelled)break;
     setPreparing(false);
     if(i+1<segments.length){
      next=desktop.synthesizeSpeech(segments[i+1]);
      next.catch(()=>{});
     }
     audioUrl=URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));
     audio=new Audio(audioUrl);
     const played=await new Promise((resolve,reject)=>{
      finishSegment=resolve;
      audio.onended=()=>resolve(true);
      audio.onerror=()=>reject(Error('Could not play neural speech audio'));
      audio.play().catch(reject);
     });
     releaseAudio();
     if(!played)break;
    }
    return;
   }
   const voice=chooseSpeechVoice(synth?.getVoices()||[],navigator.language);
   let index=0;
   if(synth&&voice){
    for(;index<segments.length&&!cancelled;index++){
     const spoken=await new Promise(resolve=>{
      finishSegment=resolve;
      const utterance=new SpeechSynthesisUtterance(segments[index]);
      utterance.voice=voice;utterance.rate=.94;utterance.lang=voice.lang;
      utterance.onend=()=>resolve(true);
      utterance.onerror=()=>resolve(false);
      synth.speak(utterance);
     });
     if(!spoken)break;
    }
   }
   if(!cancelled&&index<segments.length){
    if(!desktop?.speakText)throw Error('No compatible local voice is available');
    await desktop.speakText(segments.slice(index).join('\n\n'));
   }
  }catch(error){
   if(!cancelled){
    desktop?.stopSpeaking?.();
    const message=error.message?.replace(/^Error invoking remote method 'speech:synthesize': Error: /,'');
    fail(Error(message||'Could not read this response aloud'));
   }
  }
  finally{
   releaseAudio();
   if(activePlayback===operation)activePlayback=null;
   if(playback.current===operation){playback.current=null;setPreparing(false);setReading(false);}
  }
 }
 return <div className="message-actions" aria-label="Message actions">
  <button type="button" className="icon-btn" aria-label={copied?'Copied':'Copy message'} title={copied?'Copied':'Copy'} onClick={copy}>{copied?<Check/>:<Copy/>}</button>
  {assistant&&<>
   <button type="button" className="icon-btn" aria-label="Download as Markdown" title="Download as Markdown" onClick={download}><Download/></button>
   <button type="button" className="icon-btn" aria-label={reading?'Stop reading':'Read aloud'} title={preparing?'Preparing offline voice. Click to stop.':reading?'Stop reading':'Read aloud'} onClick={read}>{reading?<Square/>:<Volume2/>}</button>
   {preparing&&<span role="status" className="speech-status">Preparing voice…</span>}
  </>}
 </div>;
}
