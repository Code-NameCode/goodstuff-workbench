import React,{useEffect,useState} from 'react';
import {MessageMarkdown} from './DocumentPreview.jsx';
import StyledExports from './StyledExports.jsx';
import './council.css';

export default function CouncilPanel({project,api,onSend}){
 const [models,M]=useState([]),[selected,S]=useState([]),[question,Q]=useState(''),[rounds,R]=useState(2),[context,C]=useState(false);
 const [history,H]=useState([]),[discussion,D]=useState(null),[busy,B]=useState(false),[error,E]=useState(''),[search,F]=useState(''),[parent,P]=useState(null);
 const [savedAdvice,L]=useState(null);
 const pid=project?.id||null;
 useEffect(()=>{let live=true;api('council/models').then(r=>{if(live)M(r.models);}).catch(e=>{if(live)E(e.message);});return()=>{live=false;};},[api]);
 useEffect(()=>{
  let live=true,timer;
  async function refresh(){try{
   const rows=await api('council?'+new URLSearchParams(pid?{project:pid}:{}));if(live)H(rows);
   if(discussion?.id){const item=await api('council/discussion?id='+encodeURIComponent(discussion.id));if(live)D(item);}
  }catch(e){if(live)E(e.message);}finally{if(live)timer=setTimeout(refresh,800);}}
  refresh();return()=>{live=false;clearTimeout(timer);};
 },[api,pid,discussion?.id]);
 async function request(fn){B(true);E('');try{await fn();}catch(e){E(e.message);}finally{B(false);}}
 async function open(id){await request(async()=>{const item=await api('council/discussion?id='+id);D(item);P(null);});}
 function fresh(){D(null);P(null);Q('');C(false);E('');}
 async function start(event){event.preventDefault();await request(async()=>{
  const item=await api('council','POST',{projectId:pid,question,models:selected,rounds,useContext:context,parentId:parent});D(item);P(null);Q('');
 });}
 function follow(text){S(discussion.models);R(discussion.rounds);C(discussion.useContext);Q(text);P(discussion.id);D(null);}
 const running=discussion?.status==='running';
 return <div className="council-panel">
  <header className="council-heading"><div><strong>Council</strong><small>Think it through together</small></div><button className="secondary" onClick={fresh}>New discussion</button></header>
  {error&&<p className="council-error" role="alert">{error}</p>}
  <label className="council-history">Saved discussions<select aria-label="Saved Council discussions" value={discussion?.id||''} onChange={e=>e.target.value?open(e.target.value):fresh()}><option value="">New discussion</option>{history.map(item=><option key={item.id} value={item.id}>{item.question.slice(0,65)} · {item.status}</option>)}</select></label>
  {!discussion?<form className="council-setup" onSubmit={start}>
   {parent&&<p className="sub">Continuing a saved Council discussion with the same project context setting.</p>}
   <label>Question<textarea aria-label="Council question" required maxLength={6000} rows={4} value={question} onChange={e=>Q(e.target.value)} placeholder="What should we think through?"/></label>
   <fieldset><legend>Models <span>{selected.length}/6</span></legend><input aria-label="Search Council models" placeholder="Search configured models" value={search} onChange={e=>F(e.target.value)}/>
    <div className="council-models">{models.filter(m=>m.label.toLowerCase().includes(search.toLowerCase())).map(m=><label key={m.id}><input type="checkbox" checked={selected.includes(m.id)} disabled={!selected.includes(m.id)&&selected.length===6} onChange={e=>S(old=>e.target.checked?[...old,m.id]:old.filter(id=>id!==m.id))}/><span>{m.label}</span></label>)}</div>
    {!models.length&&<p className="sub">Add providers and models in Settings to use Council.</p>}
   </fieldset>
   <div className="council-options"><label>Rounds<select value={rounds} onChange={e=>R(Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    <label className="council-check"><input type="checkbox" disabled={!project||!!parent} checked={context} onChange={e=>C(e.target.checked)}/>Include project context</label></div>
   <p className="sub">{context?'Council can read relevant files, rules, memory, and recent sessions in '+project.name+'.':'Only your question and Council discussion are shared.'} Each model contributes once per round. Your provider usage charges apply.</p>
   <button className="primary" disabled={busy||selected.length<2||!question.trim()}>Start Council</button>
  </form>:<>
   <div className="council-topic"><h3>{discussion.question}</h3><span className="badge">{discussion.status}</span><small>{discussion.models.length} models · {discussion.rounds} rounds · {discussion.useContext?'Project context included':'Project context off'}</small>
    {running?<button className="secondary" disabled={busy} onClick={()=>request(async()=>D(await api('council/stop','POST',{id:discussion.id})))}>Stop discussion</button>:<button className="text-btn" disabled={busy} onClick={()=>{if(confirm('Delete this Council discussion?'))request(async()=>{await api('council','DELETE',{id:discussion.id});fresh();});}}>Delete discussion</button>}
    {discussion.conclusion&&<button className="secondary" disabled={busy||savedAdvice===discussion.id} onClick={()=>request(async()=>{await api('library/import','POST',{kind:'council',id:discussion.id});L(discussion.id);})}>{savedAdvice===discussion.id?'Saved to Library':'Save to Library'}</button>}
    {discussion.conclusion&&<StyledExports kind="council" id={discussion.id}/>}
   </div>
   {discussion.useContext&&<details className="council-sources"><summary>Context sources ({discussion.sources.length})</summary><p className="sub">{discussion.contextNotice}</p><ul>{discussion.sources.map(s=><li key={s}>{s}</li>)}</ul>{!!discussion.omitted.length&&<p className="sub">Omitted or shortened · {discussion.omitted.join(', ')}</p>}</details>}
   <div className="council-transcript" aria-label="Council discussion">{discussion.entries.map(entry=><article className={'council-entry '+(entry.kind==='conclusion'?'council-conclusion':'')} key={entry.id}><header><strong>{entry.kind==='conclusion'?'Conclusion':entry.label}</strong><small>{entry.kind==='conclusion'?entry.label:'Round '+entry.round} · {entry.status}</small></header>{entry.text?<MessageMarkdown text={entry.text}/>:entry.status==='running'?<p className="sub">Considering the question…</p>:null}{entry.error&&<p className="council-error">{entry.error}</p>}</article>)}</div>
   {discussion.error&&<p role="status" className="council-error">{discussion.error}</p>}
   {!!discussion.followUps.length&&<section className="council-followups"><h3>Suggested follow-ups</h3>{discussion.followUps.map((text,i)=><div key={i}><p>{text}</p><button className="secondary" disabled={running} onClick={()=>follow(text)}>Continue in Council</button><button className="text-btn" onClick={()=>onSend('Council conclusion\n\n'+discussion.conclusion+'\n\nFollow-up\n\n'+text)}>Send to main chat</button></div>)}</section>}
  </>}
 </div>;
}
