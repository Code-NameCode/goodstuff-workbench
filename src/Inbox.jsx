import React,{useState} from 'react';
import {Inbox as InboxIcon,Check,X,ArrowUpRight,MessageSquare,RefreshCw,FileDiff,FileText,Mail,Activity,AlertCircle,Clock} from 'lucide-react';
import {ReferenceChip,useReferences} from './ReferenceContext.jsx';
const icon={diff:FileDiff,artifact:FileText,email:Mail,run:Activity,failure:AlertCircle};
export default function Inbox({state,api,projectId,openItem,reply,fail}){
 const [filter,F]=useState('pending'),[scope,S]=useState('all'),[busy,B]=useState(null);
 const items=(state.inbox||[]).filter(i=>(filter==='all'||i.status===filter)&&(scope==='all'||i.projectId===scope));
 const pending=(state.inbox||[]).filter(i=>i.status==='pending').length;
 async function decide(i,action){B(i.id);try{await api('inbox/action','POST',{id:i.id,action})}catch(e){fail(e)}finally{B(null)}}
 return <div className="page-pad inbox-page"><div className="page-heading"><div><h1>Inbox</h1><p className="sub">{pending} awaiting review across your workspace.</p></div><button className="secondary" onClick={()=>projectId&&api('inbox/scan','POST',{projectId}).catch(fail)}><RefreshCw size={15}/> Scan changes</button></div>
 <div className="inbox-filter"><div className="filter-tabs">{['pending','approved','rejected','all'].map(x=><button key={x} aria-pressed={filter===x} onClick={()=>F(x)}>{x==='pending'?'Needs review':x[0].toUpperCase()+x.slice(1)}</button>)}</div><select aria-label="Filter projects" value={scope} onChange={e=>S(e.target.value)}><option value="all">All projects</option>{state.projects.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></div>
 {items.length===0?<div className="inbox-empty"><div className="empty-icon"><InboxIcon size={27}/></div><h2>{filter==='pending'?'You’re all caught up':'No items'}</h2><p className="sub">Trigger results, generated artifacts and pending changes appear here.</p></div>:<div className="inbox-list">{items.map(i=>{const I=icon[i.kind]||Activity;const refs=(i.referenceIds||[]).map(id=>state.references?.find(r=>r.id===id)).filter(Boolean);return <article className="review-card" key={i.id}><div className="review-head"><span className={'review-icon '+i.kind}><I size={20}/></span><div><h2>{i.title}</h2><small>{state.projects.find(p=>p.id===i.projectId)?.name} · {new Date(i.created).toLocaleString()}</small></div><span className={'status-pill '+i.status}>{i.status}</span></div>
 {i.email&&<div className="email-draft-label">To: {i.email.to||'Not specified'} · Subject: {i.email.subject}</div>}
 <p className="review-summary">{i.summary}</p>{refs.length>0&&<div className="reference-strip">{refs.map(r=><ReferenceChip key={r.id} reference={r}/>)}</div>}
 <div className="review-actions">{i.status==='pending'?<><button className="primary" disabled={busy===i.id} onClick={()=>i.kind==='self-update'?openItem(i):decide(i,'approve')}><Check size={15}/> {i.kind==='self-update'?'Review & apply':'Approve'}</button><button className="secondary" disabled={busy===i.id} onClick={()=>decide(i,'reject')}><X size={15}/> Reject</button></>:i.kind!=='self-update'&&<button className="secondary" onClick={()=>decide(i,'reopen')}>Reopen</button>}
 <button className="secondary" onClick={()=>openItem(i)}><ArrowUpRight size={14}/> Open in pane</button><button className="secondary" onClick={()=>reply(i)}><MessageSquare size={14}/> Reply</button></div>
 {i.kind==='email'&&<small className="review-note">Approval records your decision; Gmail access is read-only and no email is sent.</small>}{i.kind==='diff'&&<small className="review-note">Approval marks the change reviewed. Reject does not overwrite files.</small>}
 </article>})}</div>}
 </div>
}
