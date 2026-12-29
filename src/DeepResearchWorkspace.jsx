import React,{useEffect,useState} from 'react';
import DeepResearchPanel from './DeepResearchPanel.jsx';

export function useResearchRuns(api,subscribe){
 const [runs,R]=useState([]);
 useEffect(()=>{
  let live=true,timer;
  async function refresh(){try{const rows=await api('research');if(live)R(rows);}catch{}}
  function schedule(){if(!timer)timer=setTimeout(()=>{timer=null;refresh();},400);}
  const unsubscribe=subscribe(message=>{if(message.type==='research.updated')schedule();});
  refresh();const interval=setInterval(refresh,15000);
  return()=>{live=false;clearTimeout(timer);clearInterval(interval);unsubscribe();};
 },[api,subscribe]);
 return runs;
}

export default function DeepResearchWorkspace({projects,api,runs,target}){
 const [scope,S]=useState(target?.projectId||''),[selected,D]=useState(target?.id||null);
 const project=projects.find(p=>p.id===scope)||null;
 const active=runs.filter(r=>r.status==='running');
 function open(run){S(run.projectId||'');D(run.id);}
 return <div className="page-pad research-workspace">
  <div className="page-heading"><div><h1>Deep Research</h1><p className="sub">Dedicated research agents continue working while you use other parts of Workbench.</p></div></div>
  <section className="research-background" aria-label="Background research">
   <h3>Background activity</h3>
   {active.length?active.map(r=><button className="secondary research-active-run" key={r.id} onClick={()=>open(r)}>
    <span className="dot running"/><span>{r.question}</span><small>{r.stage}</small>
   </button>):<p className="sub">No research agents are running.</p>}
   <label>All research runs<select value="" onChange={e=>{const r=runs.find(item=>item.id===e.target.value);if(r)open(r);}}>
    <option value="">Open a saved run</option>{runs.map(r=><option key={r.id} value={r.id}>{r.question.slice(0,65)} · {r.status} · {projects.find(p=>p.id===r.projectId)?.name||'General research'}</option>)}
   </select></label>
  </section>
  <label className="research-scope">Research workspace<select value={scope} onChange={e=>{S(e.target.value);D(null);}}>
   <option value="">General research</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
  </select></label>
  <DeepResearchPanel key={scope+':'+(selected||'new')} project={project} api={api} initialId={selected}/>
 </div>;
}
