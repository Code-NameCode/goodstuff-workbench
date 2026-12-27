import React,{forwardRef,useCallback,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react';
import {ArrowDown} from 'lucide-react';
import './chat-history.css';

const nearBottom=el=>el.scrollHeight-el.clientHeight-el.scrollTop<48;
export default forwardRef(function ChatHistory({children,sessionKey,positions,empty=false},ref){
 const scroller=useRef(null),column=useRef(null),following=useRef(true),lastTop=useRef(0),signature=useRef('');
 const [turns,setTurns]=useState([]),[active,setActive]=useState(-1),[pinned,setPinned]=useState(true);
 const setFollow=useCallback(value=>{following.current=value;setPinned(value);},[]);
 const update=useCallback(()=>{
  const el=scroller.current,body=column.current;if(!el||!body)return;
  const nodes=[...body.querySelectorAll('[data-chat-turn]')];
  const labels=nodes.map(n=>n.dataset.chatLabel||'User message');
  const sig=JSON.stringify(labels);
  if(sig!==signature.current){signature.current=sig;setTurns(labels);}
  const top=el.getBoundingClientRect().top,threshold=top+el.clientHeight*.3;
  let index=-1;
  nodes.forEach((node,i)=>{if(node.getBoundingClientRect().top<=threshold)index=i;});
  if(nodes.length&&nearBottom(el))index=nodes.length-1;
  setActive(index);
 },[]);
 const follow=useCallback(()=>{
  const el=scroller.current;if(!el)return;
  setFollow(true);el.scrollTop=el.scrollHeight;lastTop.current=el.scrollTop;update();
 },[setFollow,update]);
 useImperativeHandle(ref,()=>({follow}),[follow]);
 useLayoutEffect(()=>{
  const el=scroller.current;if(!el)return;
  const saved=positions?.current?.get(sessionKey);
  setFollow(saved?.following??true);
  el.scrollTop=saved&&!saved.following?saved.top:el.scrollHeight;
  lastTop.current=el.scrollTop;update();
  return()=>{if(positions&&sessionKey)positions.current.set(sessionKey,{top:el.scrollTop,following:following.current});};
 },[sessionKey,positions,setFollow,update]);
 useLayoutEffect(()=>{
  const el=scroller.current,body=column.current;if(!el||!body)return;
  const resize=()=>{if(following.current){el.scrollTop=el.scrollHeight;lastTop.current=el.scrollTop;}update();};
  resize();
  const observer=new ResizeObserver(resize);observer.observe(body);observer.observe(el);
  return()=>observer.disconnect();
 },[update]);
 useLayoutEffect(()=>{
  const el=scroller.current;if(!el)return;
  if(following.current){el.scrollTop=el.scrollHeight;lastTop.current=el.scrollTop;}
  update();
 });
 function onScroll(){
  const el=scroller.current;if(!el)return;
  const up=el.scrollTop<lastTop.current-2;
  if(up)setFollow(false);
  else if(nearBottom(el))setFollow(true);
  lastTop.current=el.scrollTop;update();
 }
 function jump(index){
  const el=scroller.current,node=column.current?.querySelectorAll('[data-chat-turn]')[index];if(!el||!node)return;
  setFollow(false);
  const top=el.scrollTop+node.getBoundingClientRect().top-el.getBoundingClientRect().top-18;
  el.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 }
 return <div className={'chat-history '+(empty?'empty-history':'')}>
  <div className="messages" ref={scroller} onScroll={onScroll} onWheel={e=>{if(e.deltaY<0&&e.currentTarget.scrollTop>0)setFollow(false);}}>
   <div className="chat-message-column" ref={column}>{children}</div>
  </div>
  {turns.length>1&&<nav className="chat-navigation-track" aria-label="Chat navigation">
   {turns.map((label,i)=><button type="button" key={i} aria-label={'Jump to message '+(i+1)+': '+label} aria-current={active===i?'location':undefined} title={label} onClick={()=>jump(i)}><span/></button>)}
  </nav>}
  {!pinned&&<button type="button" className="jump-latest" onClick={follow}><ArrowDown size={15}/> Latest</button>}
 </div>;
});
