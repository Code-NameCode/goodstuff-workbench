import React,{useEffect,useState} from 'react';
import {Bot,Lock,Pencil,Plus,Play,Trash2,Sparkles} from 'lucide-react';
import './custom-agents.css';

const blank=()=>({name:'',description:'',instructions:'',model:''});
export default function CustomAgentsWorkspace({api,projects,projectId,onRun,fail}){
 const [agents,A]=useState([]),[models,M]=useState([]),[selected,S]=useState('seo');
 const [draft,D]=useState(null),[request,Q]=useState(''),[prompt,P]=useState(''),[scope,T]=useState(projectId||''),[busy,B]=useState(false);
 const current=agents.find(a=>a.id===selected);
 async function load(){A(await api('custom-agents'));}
 useEffect(()=>{load().catch(fail);api('composer/models?agent=pi').then(r=>M(r.models||[])).catch(fail);},[]);
 async function action(fn){B(true);try{await fn();}catch(e){fail(e);}finally{B(false);}}
 function create(){S('');D(blank());Q('');P('');}
 function choose(id){S(id);D(null);Q('');P('');}
 async function save(){
  const saved=await api('custom-agents',draft.id?'PUT':'POST',draft);
  await load();choose(saved.id);
 }
 async function remove(){
  if(!current||current.builtin||!confirm('Delete '+current.name+'?'))return;
  await api('custom-agents','DELETE',{id:current.id});await load();choose('seo');
 }
 async function generate(){
  const result=await api('custom-agents/draft','POST',{request,model:draft.model||undefined});
  D(old=>({...old,...result}));
 }
 const modelField=<label>Model<select value={draft?.model||''} onChange={e=>D({...draft,model:e.target.value})}>
  <option value="">Provider default</option>
  {draft?.model&&!models.some(m=>m.id===draft.model)&&<option value={draft.model}>{draft.model}</option>}
  {models.map(m=><option key={m.id} value={m.id}>{m.label||m.id}</option>)}
 </select></label>;
 return <div className="page-pad custom-agents-page">
  <div className="page-heading"><div><h1>Custom Agents</h1><p className="sub">Create reusable agents with their own instructions and model.</p></div>
   <button className="primary" disabled={busy} onClick={create}><Plus size={16}/> New agent</button></div>
  <div className="custom-agent-layout">
   <nav aria-label="Custom agents" className="custom-agent-list">{agents.map(a=><button key={a.id} aria-current={selected===a.id&&!draft?'true':undefined} onClick={()=>choose(a.id)}>
    <Bot size={18}/><span><strong>{a.name}</strong><small>{a.builtin?'Built-in':a.description||'Custom agent'}</small></span>{a.builtin&&<Lock size={13}/>}
   </button>)}</nav>
   <section className="custom-agent-detail">
    {draft?<form onSubmit={e=>{e.preventDefault();void action(save);}}>
     <h2>{draft.id?'Edit agent':'Create agent'}</h2>
     <div className="custom-agent-generate"><label>Describe the agent for the model<textarea rows={3} value={request} onChange={e=>Q(e.target.value)} placeholder="An agent that reviews product documentation for clarity…"/></label>
      <button type="button" className="secondary" disabled={busy||!request.trim()} onClick={()=>void action(generate)}><Sparkles size={15}/> Generate draft</button></div>
     <label>Name<input required maxLength={100} disabled={draft.builtin} value={draft.name} onChange={e=>D({...draft,name:e.target.value})}/></label>
     <label>Description<input maxLength={300} value={draft.description} onChange={e=>D({...draft,description:e.target.value})}/></label>
     {modelField}
     <label>Instructions<textarea required maxLength={50000} rows={15} value={draft.instructions} onChange={e=>D({...draft,instructions:e.target.value})}/></label>
     <div className="custom-agent-actions"><button className="primary" disabled={busy}>Save agent</button><button type="button" className="secondary" onClick={()=>choose(selected||'seo')}>Cancel</button></div>
    </form>:current?<><h2>{current.name}</h2><p className="sub">{current.description}</p>
     <p className="sub">{current.builtin&&'Built-in · '}Model {current.model||'Provider default'}</p>
     <div className="custom-agent-actions"><button className="secondary" onClick={()=>{D({...current});Q('');}}><Pencil size={15}/> Edit</button>
      {!current.builtin&&<button className="secondary" disabled={busy} onClick={()=>void action(remove)}><Trash2 size={15}/> Delete</button>}</div>
     <form onSubmit={e=>{e.preventDefault();void action(async()=>{await onRun(current.id,prompt,scope);});}}>
      <label>Workspace<select value={scope} onChange={e=>T(e.target.value)}><option value="">General chat</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Task<textarea required rows={4} value={prompt} onChange={e=>P(e.target.value)} placeholder={current.id==='seo'?'Enter a website URL and optional audit tier':'Describe what you want the agent to do'}/></label>
      <button className="primary" disabled={busy||!prompt.trim()}><Play size={15}/> Run agent</button>
     </form>
     <details><summary>Agent instructions</summary><pre>{current.instructions}</pre></details>
    </>:<p className="sub">Select an agent or create one.</p>}
   </section>
  </div>
 </div>;
}
