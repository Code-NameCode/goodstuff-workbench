import React,{useEffect,useRef,useState} from 'react';

// Pace incoming deltas without delaying the final response.
export default function StreamingText({text='',streaming=false,children}){
 const [visible,setVisible]=useState(streaming?'':text);
 const shown=useRef(visible),target=useRef(text);
 target.current=text;
 useEffect(()=>{
  if(!streaming){shown.current=target.current;setVisible(target.current);return;}
  let frame,last=0;
  const tick=now=>{
   if(now-last>=32){
    last=now;const next=target.current,old=shown.current;
    if(!next.startsWith(old)){shown.current=next;setVisible(next);}
    else if(next.length>old.length){
     let end=Math.min(next.length,old.length+Math.max(2,Math.ceil((next.length-old.length)*.28)));
     if(end<next.length&&/[\uD800-\uDBFF]/.test(next[end-1]))end++;
     shown.current=next.slice(0,end);setVisible(shown.current);
    }
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[streaming]);
 return <div className={'streaming-text '+(streaming?'is-streaming':'')}>{children(streaming?visible:text)}</div>;
}
