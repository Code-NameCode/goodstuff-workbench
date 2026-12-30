import React,{useState} from 'react';
import {Inbox as InboxIcon,Check,X,ArrowUpRight,MessageSquare,RefreshCw,FileDiff,FileText,Mail,Activity,AlertCircle,Shield,ArrowLeft,Search,CheckCheck} from 'lucide-react';
import {ReferenceChip} from './ReferenceContext.jsx';
import {MessageMarkdown} from './DocumentPreview.jsx';
import StoredChangePreview from './StoredChangePreview.jsx';
import {isInboxUpdate,needsInboxReview,unreadInboxUpdate,inboxCounts,canClearInboxItem} from '../server/inbox-types.mjs';
import './inbox.css';

const icons={diff:FileDiff,artifact:FileText,email:Mail,run:Activity,failure:AlertCircle,'self-update':Shield};
const labels={diff:'File change',artifact:'Artifact',email:'Email draft',run:'Run result',failure:'Run issue','self-update':'Interface update'};
function date(value){return new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
export default function Inbox({state,api,projectId,openItem,reply,fail}){
 const [tab,T]=useState('review'),[scope,S]=useState('all'),[query,Q]=useState(''),[selected,select]=useState(null),[mobileDetail,M]=useState(false),[busy,B]=useState(false);
 const all=(state.inbox||[]).filter(i=>!i.dismissedAt),scoped=all.filter(i=>scope==='all'||i.projectId===scope);
 const counts=inboxCounts(scoped);
 const items=scoped.filter(i=>(tab==='review'?needsInboxReview(i):tab==='updates'?unreadInboxUpdate(i):!needsInboxReview(i)&&!unreadInboxUpdate(i)))
  .filter(i=>[i.title,i.summary,labels[i.kind],state.projects.find(p=>p.id===i.projectId)?.name].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
  .sort((a,b)=>String(b.created).localeCompare(String(a.created)));
 const current=items.find(i=>i.id===selected)||items[0];
 function changeTab(value){T(value);select(null);M(false);}
 async function action(item,act){B(true);try{await api('inbox/action','POST',{id:item.id,action:act});select(null);M(false);}catch(e){fail(e);}finally{B(false);}}
 async function markAll(){const ids=items.filter(unreadInboxUpdate).map(i=>i.id);B(true);try{for(let n=0;n<ids.length;n+=100)await api('inbox/action','POST',{action:'read-updates',ids:ids.slice(n,n+100)});M(false);select(null);}catch(e){fail(e);}finally{B(false);}}
 async function markReviewsSeen(){const ids=all.filter(item=>needsInboxReview(item)&&!item.seenAt).map(item=>item.id);B(true);try{for(let n=0;n<ids.length;n+=100)await api('inbox/action','POST',{action:'see-reviews',ids:ids.slice(n,n+100)});}catch(e){fail(e);}finally{B(false);}}
 async function clearAll(){
  if(!confirm('Clear notifications and history for '+(scope==='all'?'all projects':projectName(scope))+'? Pending approvals will stay in the Inbox.'))return;
  B(true);
  try{await api('inbox/action','POST',{action:'clear-all',projectId:scope==='all'?null:scope});select(null);M(false);}
  catch(error){fail(error);}
  finally{B(false);}
 }
 async function scan(){if(!projectId)return;B(true);try{await api('inbox/scan','POST',{projectId});}catch(e){fail(e);}finally{B(false);}}
 const projectName=id=>state.projects.find(p=>p.id===id)?.name||'General workspace';
 const refs=current?(current.referenceIds||[]).map(id=>state.references?.find(r=>r.id===id)).filter(Boolean):[];
 return <div className="page-pad inbox-page inbox-workspace">
  <div className="page-heading"><div><h1>Inbox</h1><p className="sub">Review decisions and follow workspace activity.</p></div>
   <button className="secondary" disabled={busy||!projectId} onClick={()=>void scan()}><RefreshCw size={15}/> Scan current project</button></div>
  <div className="inbox-toolbar">
   <div className="filter-tabs" aria-label="Inbox categories">
    {[['review','Needs attention',counts.review],['updates','Updates',counts.updates],['history','History',null]].map(([id,label,count])=><button key={id} aria-pressed={tab===id} onClick={()=>changeTab(id)}>{label}{count>0&&<span className="inbox-count">{count}</span>}</button>)}
   </div>
   <select aria-label="Filter projects" value={scope} onChange={e=>{S(e.target.value);select(null);M(false);}}><option value="all">All projects</option>{state.projects.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select>
   <button className="secondary" disabled={busy||!scoped.some(canClearInboxItem)} onClick={()=>void clearAll()}>Clear All</button>
  </div>
  <div className={'inbox-layout '+(mobileDetail?'show-detail':'')}>
   <section className="inbox-list-pane" aria-label="Inbox items">
    <label className="inbox-search"><Search size={15}/><input placeholder="Search inbox" value={query} onChange={e=>Q(e.target.value)}/></label>
    {tab==='updates'&&items.length>0&&<button className="inbox-mark-all" disabled={busy} onClick={()=>void markAll()}><CheckCheck size={15}/> Mark visible updates read</button>}
    {tab==='review'&&all.some(item=>needsInboxReview(item)&&!item.seenAt)&&<button className="inbox-mark-all" disabled={busy} onClick={()=>void markReviewsSeen()}><CheckCheck size={15}/> Mark all as seen</button>}
    {!items.length?<div className="inbox-empty"><InboxIcon size={27}/><h2>{query?'No matches':tab==='review'?'You’re all caught up':tab==='updates'?'No unread updates':'No history yet'}</h2><p className="sub">{tab==='review'?'Items requiring a decision will appear here.':'Activity will appear here as your workspace changes.'}</p></div>:
     items.map(i=>{const Icon=icons[i.kind]||Activity;return <button key={i.id} className={'inbox-row '+(current?.id===i.id?'selected':'')+(i.seenAt?' seen':'')} onClick={()=>{select(i.id);M(true);}}>
      <span className="inbox-row-icon"><Icon size={17}/></span><span className="inbox-row-text"><b>{i.title}</b><small>{projectName(i.projectId)} · {labels[i.kind]||'Activity'}</small></span><time>{date(i.created)}</time>
     </button>;})}
   </section>
   <section className="inbox-detail" aria-label="Item details">
    {current?<><button className="inbox-back secondary" onClick={()=>M(false)}><ArrowLeft size={15}/> Back to list</button>
     <div className="inbox-detail-meta">{labels[current.kind]||'Activity'} · {projectName(current.projectId)} · {date(current.created)}</div>
     <h2>{current.title}</h2>
     {current.email&&<div className="email-draft-label">To: {current.email.to||'Not specified'} · Subject: {current.email.subject}</div>}
     {current.summary&&<div className="inbox-body"><MessageMarkdown text={current.summary}/></div>}
     {refs.length>0&&<div className="reference-strip">{refs.map(r=><ReferenceChip key={r.id} reference={r}/>)}</div>}
     {current.kind==='diff'&&refs.filter(r=>r.kind==='diff').map(r=><StoredChangePreview key={r.id} reference={r}/>)}
     <div className="review-actions">
      {needsInboxReview(current)&&<><button className="primary" disabled={busy} onClick={()=>current.kind==='self-update'?openItem(current):void action(current,'approve')}><Check size={15}/>{current.kind==='self-update'?'Review & apply':current.kind==='failure'?'Acknowledge':'Mark reviewed'}</button>
       <button className="secondary" disabled={busy} onClick={()=>void action(current,'reject')}><X size={15}/> {current.kind==='self-update'?'Reject':'Dismiss'}</button></>}
      {unreadInboxUpdate(current)&&<button className="secondary" disabled={busy} onClick={()=>void action(current,'read')}><Check size={15}/> Mark read</button>}
      {!isInboxUpdate(current)&&current.kind!=='self-update'&&current.status!=='pending'&&<button className="secondary" disabled={busy} onClick={()=>void action(current,'reopen')}>Reopen</button>}
      {(current.path||current.sessionId||current.referenceIds?.length>0||current.kind==='self-update')&&<button className="secondary" onClick={()=>openItem(current)}><ArrowUpRight size={15}/>{current.path?'Open file':'Open source'}</button>}
      {current.sessionId&&<button className="secondary" onClick={()=>reply(current)}><MessageSquare size={15}/> Follow up</button>}
     </div>
     {current.kind==='email'&&<p className="review-note">Review records your decision. No email is sent.</p>}
     {current.kind==='diff'&&<p className="review-note">Review records your decision. Dismissing does not change the file.</p>}
    </>:<div className="inbox-detail-placeholder"><InboxIcon size={25}/><p>Select an item to view its details.</p></div>}
   </section>
  </div>
 </div>;
}
