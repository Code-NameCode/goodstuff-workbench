import React,{useEffect,useState} from 'react';
import {Brain,Check,ChevronRight,LoaderCircle,Terminal,TriangleAlert,Wrench,Users} from 'lucide-react';
import './agent-activity.css';
import {thoughtDuration,durationLabel} from '../server/chat-time.mjs';

export function AgentSpinner(){return <LoaderCircle className="agent-spinner" size={16} aria-hidden="true"/>;}

// Text boundaries are significant even when a later delta updates an earlier part.
export function groupActivityParts(parts=[],events=[]){
 const byId=new Map(events.map(event=>[event.id,event]));
 const groups=[];let current=null;
 for(const part of parts){
  if(part.type==='text'){
   if(!part.text)continue;
   current=null;groups.push(part);continue;
  }
  const event=byId.get(part.id);if(!event)continue;
  if(!current){current={type:'activity',id:part.id,events:[]};groups.push(current);}
  current.events.push(event);
 }
 return groups;
}

function summary(events,now){
 const counts=new Map();
 for(const event of events){
  const label=event.label||'Tool';
  const kind=event.type==='thinking'?'thinking':/^(read|open|view)/i.test(label)?'files':/^(grep|search|find|glob)/i.test(label)?'searches':'steps';
  counts.set(kind,(counts.get(kind)||0)+1);
 }
 const files=counts.get('files'),searches=counts.get('searches'),steps=counts.get('steps'),thought=counts.get('thinking');
 const plural=(n,word)=>n+' '+word+(n===1?'':'s');
 const explored=[files&&plural(files,'file'),searches&&plural(searches,'search')].filter(Boolean);
 const duration=thoughtDuration(events,now);
 const lines=[explored.length?'Explored '+explored.join(', '):null,steps?'Ran '+plural(steps,'step'):null,thought?(duration?'Thought for '+durationLabel(duration):'Thought'):null].filter(Boolean);
 return lines.join(' · ')||plural(events.length,'step');
}
function activeLabel(events){
 const children=events.filter(item=>item.type==='subagent'&&item.status==='running').length;
 if(children)return 'Running '+children+' subagent'+(children===1?'':'s')+'…';
 const event=events.findLast(item=>item.status==='running')||events.at(-1);
 if(!event)return 'Working…';
 if(event.permissionId)return 'Permission required';
 if(event.type==='thinking')return 'Thinking…';
 if(/^(read|open|view)/i.test(event.label))return 'Reading files…';
 if(/^(grep|search|find|glob)/i.test(event.label))return 'Searching…';
 return 'Working…';
}
function ActivityItem({event,onPermission}){
 const [open,setOpen]=useState(!!event.permissionId);
 const [pending,setPending]=useState(false);
 useEffect(()=>{if(event.permissionId)setOpen(true);},[event.permissionId]);
 async function decide(decision){setPending(true);try{await onPermission(event.permissionId,decision);}finally{setPending(false);}}
 const Icon=event.type==='subagent'?Users:event.type==='thinking'?Brain:event.label==='Command'?Terminal:Wrench;
 return <details className={'agent-event '+event.type} open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><Icon size={14} aria-hidden="true"/><span>{event.label}{event.type==='subagent'&&event.status==='failed'?' · Failed':''}</span>
   {event.status==='running'?<AgentSpinner/>:event.status==='failed'?<TriangleAlert size={13} aria-label="Failed"/>:<Check size={13} aria-label="Completed"/>}
  </summary>
  {event.detail&&<pre>{event.detail}</pre>}
  {event.permissionId&&onPermission&&<div className="agent-permission">
   <button disabled={pending} onClick={()=>void decide('once')}>Allow once</button>
   <button disabled={pending} onClick={()=>void decide('reject')}>Deny</button>
  </div>}
 </details>;
}
export default function AgentActivity({events=[],onPermission,streaming=false,followedByText=false}){
 const [manual,setManual]=useState(null);
 const [now,setNow]=useState(Date.now);
 const thinking=events.some(event=>event.type==='thinking'&&event.status==='running');
 useEffect(()=>{if(!thinking)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[thinking]);
 if(!events.length)return null;
 const needsPermission=events.some(event=>event.permissionId);
 const expanded=manual??needsPermission;
 const working=streaming&&!followedByText;
 return <section className="activity-group" aria-label="Agent activity">
  <button type="button" className={'activity-summary '+(working?'working':'')} aria-expanded={expanded} onClick={()=>setManual(!expanded)}>
   <ChevronRight size={14} className={expanded?'expanded':''} aria-hidden="true"/>
   <span>{working?activeLabel(events):summary(events,now)}</span>
   {working&&thinking&&<small className="thought-duration">{durationLabel(thoughtDuration(events,Math.max(now,Date.now())))}</small>}
   {working&&<AgentSpinner/>}
  </button>
  {expanded&&<div className="activity-timeline">{events.map(event=><ActivityItem key={event.id} event={event} onPermission={onPermission}/>)}</div>}
 </section>;
}
export function AgentActivityPanel({sessions,logs=[]}){
 const runs=sessions.filter(session=>session.messages.some(message=>message.events?.length));
 return <div className="panel-pad pane-scroll"><h2>Activity</h2>
  {runs.map(session=><section key={session.id}><h3>{session.title}</h3>{session.messages.map((message,index)=>message.events?.length?<AgentActivity key={index} events={message.events} streaming={session.status==='running'}/>:null)}</section>)}
  {logs.map((log,index)=><pre key={index}>{log.text}</pre>)}
  {!runs.length&&!logs.length&&<p className="sub">Agent activity will appear here during a run.</p>}
 </div>;
}
