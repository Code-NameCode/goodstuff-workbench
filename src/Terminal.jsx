import React,{useEffect,useRef} from 'react';
import {Terminal as XTerm} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
export default function Terminal({tab,projectId,subscribe,send,visible}){
 const el=useRef(null),term=useRef(null),fit=useRef(null);
 useEffect(()=>{
  const t=new XTerm({fontSize:13,fontFamily:'Consolas, "JetBrains Mono", monospace',cursorBlink:true,theme:{background:'#09090b',foreground:'#fafafa',cursor:'#d4d4d8',selectionBackground:'#3f3f46'},scrollback:5000});term.current=t;
  const f=new FitAddon();fit.current=f;t.loadAddon(f);t.open(el.current);
  const unsub=subscribe(m=>{if(m.payload?.id!==tab.id)return;if(m.type==='terminal.data'||m.type==='terminal.replay')t.write(m.payload.text);if(m.type==='terminal.exit')t.write('\r\n[Process exited]\r\n');});
  t.onData(text=>send({type:'terminal.input',id:tab.id,text}));
  const observer=new ResizeObserver(()=>{if(el.current?.offsetWidth&&el.current?.offsetHeight){try{f.fit();send({type:'terminal.resize',id:tab.id,cols:t.cols,rows:t.rows});}catch{}}});observer.observe(el.current);
  send({type:'terminal.open',id:tab.id,projectId});
  return()=>{observer.disconnect();unsub();t.dispose();};
 },[tab.id,projectId,subscribe,send]);
 useEffect(()=>{if(visible)try{fit.current?.fit();}catch{}},[visible]);
 return <div ref={el} className="terminal-view" style={{display:visible?'block':'none'}}/>;
}
