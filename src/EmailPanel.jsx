import React,{useEffect,useState} from 'react';
import {Mail,RefreshCw,Search,ArrowLeft} from 'lucide-react';
import {ReferenceButton,useReferences,dragReference} from './ReferenceContext.jsx';
export default function EmailPanel({project,tab,api,fail}){
 const [items,S]=useState([]),[thread,T]=useState(null),[query,Q]=useState(''),[loading,L]=useState(false),[error,E]=useState('');
 const refs=useReferences();
 async function load(q=query){L(true);E('');try{S(await api('email/recent?q='+encodeURIComponent(q)))}catch(e){E(e.message)}finally{L(false)}}
 async function open(id){L(true);E('');try{T(await api('email/thread?id='+encodeURIComponent(id)))}catch(e){E(e.message)}finally{L(false)}}
 useEffect(()=>{if(tab.threadId)open(tab.threadId);else load('')},[tab.threadId,project.id]);
 function draft(t,selected){const m=t.messages.at(-1);return {projectId:project.id,kind:'email',title:m?.subject||'Email thread',locator:{threadId:t.id},text:selected||t.messages.map(m=>'From: '+m.from+'\nTo: '+m.to+'\nSubject: '+m.subject+'\nDate: '+m.date+'\n'+m.text+(m.attachments.length?'\nAttachments: '+m.attachments.map(a=>a.name).join(', '):'')).join('\n\n---\n\n')}}
 return <div className="file-panel"><div className="panel-heading"><Mail size={16}/><b>{thread?'Email thread':'Gmail'}</b><span className="spacer"/>{thread?<><ReferenceButton short draft={draft(thread)}/><button className="icon-btn" title="Back to email list" onClick={()=>{T(null);load()}}><ArrowLeft size={16}/></button></>:<button className="icon-btn" aria-label="Refresh emails" onClick={()=>load()}><RefreshCw size={16}/></button>}</div>
 {!thread&&<form className="email-search" onSubmit={e=>{e.preventDefault();load()}}><input value={query} onChange={e=>Q(e.target.value)} placeholder="Search Gmail" aria-label="Search Gmail"/><button className="icon-btn" aria-label="Search emails"><Search size={16}/></button></form>}
 {loading&&<p className="panel-pad sub">Loading mail…</p>}{error&&<p className="panel-pad sub">{error}. Set up Gmail in Connections.</p>}
 <div className="pane-scroll">{thread?thread.messages.map(m=><article key={m.id} className="email-message" onContextMenu={e=>refs.menu(e,draft(thread,window.getSelection()?.toString()))}><b>{m.subject}</b><small>{m.from} · {m.date}</small><p>{m.text}</p>{m.attachments.map(a=><span className="badge" key={a.name}>{a.name}</span>)}</article>):items.map(m=><button className="mail-list-row" key={m.threadId} onClick={()=>open(m.threadId)}><b>{m.subject}</b><small>{m.from}</small><p>{m.snippet}</p></button>)}</div>
 </div>
}
