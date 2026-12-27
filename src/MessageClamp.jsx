import React,{useLayoutEffect,useRef,useState} from 'react';

export default function MessageClamp({children,forceOpen=false}){
 const inner=useRef(null);
 const [expanded,setExpanded]=useState(false),[long,setLong]=useState(false);
 useLayoutEffect(()=>{
  if(forceOpen)return;
  const el=inner.current;if(!el)return;
  const measure=()=>setLong(el.scrollHeight>300);
  measure();
  const observer=new ResizeObserver(measure);observer.observe(el);
  return()=>observer.disconnect();
 },[forceOpen]);
 if(forceOpen)return children;
 return <>
  <div className={'message-content '+(long&&!expanded&&!forceOpen?'clipped':'')}>
   <div ref={inner} style={{display:'flow-root',minWidth:0}}>{children}</div>
  </div>
  {long&&!forceOpen&&<button type="button" className="message-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'View less':'View more'}</button>}
 </>;
}
