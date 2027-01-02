import React,{useEffect,useState} from 'react';
import {MessageMarkdown} from './DocumentPreview.jsx';
import StyledExports from './StyledExports.jsx';
import './deep-research.css';

const copy=value=>structuredClone(value);
const textFile=(name,text)=>{
 const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
async function downloadBundle(id){
 const response=await fetch('/api/research/export?id='+encodeURIComponent(id));
 if(!response.ok){const error=await response.json();throw Error(error.error||'Export failed');}
 const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');
 a.href=url;a.download='research-'+id+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function ReportPreview({run}){
 const branded=run.template?.format==='goodstuff-v1'&&['quick','deep','extended'].includes(run.mode);
 const banner=branded&&run.report.match(/^!\[(Goodstuff Work: [^\n\]]+)\]\(((?:quick|deep|extended|enhanced)-banner\.svg)\)\s*/);
 return <div className="research-report">
  {banner&&<img className="research-banner" src={'/research-templates/'+banner[2]} alt={banner[1]}/>}
  <MessageMarkdown text={banner?run.report.slice(banner[0].length):run.report}/>
 </div>;
}
function TemplateEditor({mode,save}){
 const [draft,D]=useState(()=>copy(mode.versions[0])),[error,E]=useState(''),[dirty,T]=useState(false);
 function update(value){D(value);T(true);E('');}
 function section(i,patch){update({...draft,sections:draft.sections.map((s,n)=>n===i?{...s,...patch}:s)});}
 function add(){
  let n=1;while(draft.sections.some(s=>s.id==='section'+n))n++;
  const id='section'+n;update({...draft,sections:[...draft.sections,{id,title:'New section',instruction:''}],markdown:draft.markdown+'\n\n## New section\n\n{{'+id+'}}'});
 }
 function remove(id){
  if(id==='sources')return;
  update({...draft,sections:draft.sections.filter(s=>s.id!==id),markdown:draft.markdown.replaceAll('{{'+id+'}}','')});
 }
 async function importLayout(event){
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  try{
   if(file.size>20000)throw Error('Template file is too large.');
   const markdown=await file.text(),ids=[...markdown.matchAll(/\{\{([a-z][a-z0-9_]*)\}\}/g)].map(m=>m[1]).filter(id=>!['title','prepared_for','author','date','confidentiality'].includes(id));
   if(!ids.length)throw Error('Use section placeholders such as {{findings}} and {{sources}} in the Markdown file.');
   const sections=[...new Set(ids)].map(id=>draft.sections.find(s=>s.id===id)||{id,title:id.replaceAll('_',' '),instruction:''});
   const format=/\{\{(?:prepared_for|author|date|confidentiality)\}\}/.test(markdown)?'goodstuff-v1':undefined;
   update({...draft,format,markdown,sections});
  }catch(e){E(e.message);}
 }
 async function submit(){
  try{await save(draft);T(false);E('');}catch(e){E(e.message);}
 }
 return <div className="research-editor">
  <label>Template version<select value={draft.id||''} onChange={e=>{const v=mode.versions.find(v=>v.id===e.target.value);if(v){D(copy(v));T(true);}}}>
   {!draft.id&&<option value="">Draft</option>}
   {mode.versions.map(v=><option key={v.id} value={v.id}>{new Date(v.created).toLocaleString()} · {v.name}</option>)}
  </select></label>
  <label>Template name<input value={draft.name} onChange={e=>update({...draft,name:e.target.value})}/></label>
  <details><summary>Sections and instructions</summary>
   {draft.sections.map((s,i)=><div className="research-section" key={s.id}>
    <label>Section title · {s.id}<input value={s.title} onChange={e=>{
     const title=e.target.value;
     update({...draft,sections:draft.sections.map((v,n)=>n===i?{...v,title}:v),markdown:draft.markdown.replace('## '+s.title+'\n','## '+title+'\n')});
    }}/></label>
    <label>Instructions<input value={s.instruction} onChange={e=>section(i,{instruction:e.target.value})}/></label>
    {s.id!=='sources'&&<button className="secondary" onClick={()=>remove(s.id)}>Remove section</button>}
   </div>)}
   <button className="secondary" onClick={add}>Add section</button>
  </details>
  <label>Markdown layout<textarea rows={12} value={draft.markdown} onChange={e=>update({...draft,markdown:e.target.value})}/></label>
  <label>Import Markdown template<input type="file" accept=".md,.markdown,text/markdown,text/plain" onChange={importLayout}/></label>
  <p className="sub">Use {'{{title}}'} and each section placeholder once. Branded layouts also support {'{{prepared_for}}'}, {'{{author}}'}, {'{{date}}'} and {'{{confidentiality}}'}. The sources section is required.</p>
  <div className="research-actions"><button className="primary" disabled={!dirty} onClick={submit}>Save template</button>
   <button className="secondary" onClick={()=>update(copy(mode.starter))}>Load starter</button></div>
  {error&&<p role="alert" className="council-error">{error}</p>}
 </div>;
}
export default function DeepResearchPanel({project,api,initialId}){
 const [config,C]=useState(null),[modes,M]=useState([]),[mode,F]=useState('deep'),[model,V]=useState(''),[question,Q]=useState('');
 const [agentModels,A]=useState({});
 const [reportDetails,D]=useState({title:'',preparedFor:'',author:'',confidentiality:''});
 const [savedReport,L]=useState(null);
 const [runs,H]=useState([]),[selected,S]=useState(initialId||null),[run,R]=useState(null),[error,E]=useState(''),[busy,B]=useState(false);
 const [settings,G]=useState(false),[templateMode,T]=useState('deep'),[key,K]=useState('');
 const [resumeProvider,U]=useState('');
 const pid=project?.id||null,scope=pid?'project='+encodeURIComponent(pid):'scope=global';
 async function load(){
  const [c,m,h]=await Promise.all([api('research/config'),api('research/templates'),api('research?'+scope)]);
  C(c);M(m);H(h);V(old=>old||c.models[0]?.id||'');
 }
 useEffect(()=>{load().catch(e=>E(e.message));},[scope,api]);
 useEffect(()=>{
  let live=true,timer;
  async function poll(){
   try{
    const h=await api('research?'+scope);if(!live)return;H(h);
    if(selected){const r=await api('research/run?id='+encodeURIComponent(selected));if(live&&r.projectId===pid)R(r);}
   }catch(e){if(live)E(e.message);}
   finally{if(live)timer=setTimeout(poll,selected?1500:4000);}
  }
  poll();return()=>{live=false;clearTimeout(timer);};
 },[scope,selected,api]);
 async function action(fn){B(true);E('');try{await fn();}catch(e){E(e.message);}finally{B(false);}}
 function fresh(){S(null);R(null);Q('');G(false);E('');U('');}
 function open(id){R(null);S(id);G(false);E('');U('');}
 async function start(e){e.preventDefault();await action(async()=>{const r=await api('research','POST',{projectId:pid,question,mode,model,agentModels,reportDetails});open(r.id);Q('');});}
 async function saveTemplate(draft){await api('research/templates','POST',draft);M(await api('research/templates'));}
 async function configure(e){e.preventDefault();await action(async()=>{const result=await api('research/config','POST',{apiKey:key});C(old=>({...old,...result}));K('');});}
 async function selectSearch(provider){await action(async()=>{const result=await api('research/config','POST',{provider});C(old=>({...old,...result}));});}
 const chosen=modes.find(m=>m.id===mode),editor=modes.find(m=>m.id===templateMode);
 return <div className="council-panel research-panel">
  <header className="council-heading"><div><strong>Deep Research</strong><small>Autonomous, source-based reports</small></div>
   <button className="secondary" onClick={()=>G(!settings)}>{settings?'Close settings':'Settings & templates'}</button></header>
  {error&&<p role="alert" className="council-error">{error}</p>}
  {settings?<div className="research-settings">
   <h3>Web search</h3>
   <label>Search provider<select value={config?.selected||'bing'} disabled={busy} onChange={e=>selectSearch(e.target.value)}>
    <option value="bing">Bing RSS · free, no key</option>
    <option value="duckduckgo">DuckDuckGo · free, no key</option>
    <option value="brave" disabled={!config?.braveConfigured}>Brave Search · API key</option>
   </select></label>
   <p className="sub">{config?.selected==='brave'?'Search queries are sent to Brave.':config?.selected==='duckduckgo'?'Search queries are sent to DuckDuckGo. Free HTML search may be rate-limited or unavailable.':'Search queries are sent to Bing RSS. This keyless endpoint may be rate-limited or unavailable.'}</p>
   {!config?.environment&&<form onSubmit={configure}><label>Optional Brave Search API key<input type="password" autoComplete="off" value={key} onChange={e=>K(e.target.value)}/></label>
    <button className="primary" disabled={busy||!config?.secureStorage||!key.trim()}>Save search key and select Brave</button>
    {!config?.secureStorage&&<p className="sub">Use the desktop app or set BRAVE_SEARCH_API_KEY on the host.</p>}</form>}
   <h3>Report templates</h3>
   <label>Research mode<select value={templateMode} onChange={e=>T(e.target.value)}>{modes.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
   {editor&&<TemplateEditor key={editor.id+':'+editor.versions[0].id} mode={editor} save={saveTemplate}/>}
  </div>:<>
   <div className="research-actions"><button className="secondary" onClick={fresh}>New research</button></div>
   <label className="council-history">Research history<select value={selected||''} onChange={e=>e.target.value?open(e.target.value):fresh()}>
    <option value="">New research</option>{runs.map(r=><option key={r.id} value={r.id}>{r.question.slice(0,65)} · {r.status}</option>)}
   </select></label>
   {!selected?<form className="council-setup" onSubmit={start}>
    <label>Research question<textarea rows={5} maxLength={6000} required value={question} onChange={e=>Q(e.target.value)} placeholder="What would you like to investigate?"/></label>
    <label>Research mode<select value={mode} onChange={e=>F(e.target.value)}>{modes.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
    {chosen&&<p className="sub">{chosen.rounds} investigation rounds · Template {chosen.versions[0].name}</p>}
    <details className="research-agent-settings"><summary>Report details</summary>
     <label>Report title<input maxLength={120} value={reportDetails.title} onChange={e=>D({...reportDetails,title:e.target.value})} placeholder="Use research question"/></label>
     <label>Prepared for<input maxLength={120} value={reportDetails.preparedFor} onChange={e=>D({...reportDetails,preparedFor:e.target.value})} placeholder="Name or team"/></label>
     <label>Author<input maxLength={120} value={reportDetails.author} onChange={e=>D({...reportDetails,author:e.target.value})} placeholder="Goodstuff Work"/></label>
     <label>Confidentiality<input maxLength={120} value={reportDetails.confidentiality} onChange={e=>D({...reportDetails,confidentiality:e.target.value})} placeholder="e.g. Internal"/></label>
    </details>
    <label>Model<select value={model} onChange={e=>V(e.target.value)}><option value="">Choose a model</option>{config?.models.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
    <details className="research-agent-settings"><summary>Research agents</summary>
     <p className="sub">Each agent has its own research role. Choose a model per role or use the default above.</p>
     {config?.agents?.map(a=><label key={a.id}>{a.name}<select value={agentModels[a.id]||''} onChange={e=>A(old=>({...old,[a.id]:e.target.value}))}>
      <option value="">Use default model</option>{config.models.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}</select><small>{a.instruction}</small></label>)}
    </details>
    {!config?.configured&&<p className="sub">Choose an available search provider in Settings & templates to begin.</p>}
    <p className="sub">Research continues while the Workbench host is running. Model and search usage may incur charges.</p>
    <button className="primary" disabled={busy||!question.trim()||!model||!config?.configured}>Start research</button>
   </form>:run&&<article className="research-result">
    <h3>{run.question}</h3><p role="status">{run.status} · {run.stage} · Round {run.round}</p>
    {run.status==='running'&&run.agent&&<p className="sub">Active agent · {config?.agents?.find(a=>a.id===run.agent)?.name||run.agent}</p>}
    <p className="sub">{run.usage.searches} searches · {run.usage.documents} documents · {run.usage.modelCalls} model calls</p>
    {run.error&&<p className="council-error" role="alert">{run.error}</p>}
    {['failed','interrupted','stopped'].includes(run.status)&&<>
     <label>Resume search provider<select value={resumeProvider||run.searchProvider||config?.selected||'bing'} onChange={e=>U(e.target.value)}>
      <option value="bing">Bing RSS · free, no key</option><option value="duckduckgo">DuckDuckGo · free, no key</option>
      <option value="brave" disabled={!config?.braveConfigured}>Brave Search · API key</option>
     </select></label>
     <button className="secondary" onClick={()=>G(true)}>Open search settings</button>
    </>}
    <div className="research-actions">
     {run.status==='running'?<button className="secondary" disabled={busy} onClick={()=>action(async()=>{await api('research/stop','POST',{id:run.id});})}>Stop</button>:
      <><button className="secondary" disabled={busy} onClick={()=>{if(confirm('Delete this research run?'))action(async()=>{await api('research/run','DELETE',{id:run.id});fresh();});}}>Delete</button>
       {['stopped','interrupted','failed'].includes(run.status)&&<button className="primary" disabled={busy} onClick={()=>action(async()=>{R(await api('research/resume','POST',{id:run.id,searchProvider:resumeProvider||run.searchProvider||config?.selected||'bing'}));U('');})}>Resume</button>}</>}
     {run.report&&<button className="secondary" onClick={()=>textFile('research-'+run.id+'.md',run.report)}>Export Markdown</button>}
     {run.report&&['completed','incomplete'].includes(run.status)&&<StyledExports kind="reports" id={run.id}/>}
     {run.report&&<button className="secondary" disabled={busy} onClick={()=>action(()=>downloadBundle(run.id))}>Export with assets</button>}
     {run.report&&['completed','incomplete'].includes(run.status)&&<button className="secondary" disabled={busy||savedReport===run.id} onClick={()=>action(async()=>{await api('library/import','POST',{kind:'reports',id:run.id});L(run.id);})}>{savedReport===run.id?'Saved to Library':'Save to Library'}</button>}
    </div>
    {run.report&&<ReportPreview run={run}/>}
    {!!run.claims.length&&<details><summary>Verified passages ({run.claims.length})</summary>
     {run.claims.map(c=><blockquote key={c.id}><strong>{c.text}</strong>{(c.evidence||[{sourceId:c.sourceId,quote:c.quote}]).map(e=><div key={e.sourceId}><p>{e.quote}</p><small>{e.sourceId}</small></div>)}</blockquote>)}
    </details>}
    {!!run.sources.length&&<details><summary>Retrieved sources ({run.sources.length})</summary>
     <ul>{run.sources.map(s=><li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.id} · {s.title}</a> <small>{s.retrieved.slice(0,10)}</small></li>)}</ul>
    </details>}
   </article>}
  </>}
 </div>;
}
