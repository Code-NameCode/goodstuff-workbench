import React,{useEffect,useRef,useState} from 'react';
import {Plus,FileUp,Plug,BookOpen,ArrowLeft,Search,ChevronRight,FolderOpen,Sparkles} from 'lucide-react';
import './composer-add.css';

const sections=[['reports','Reports'],['templates','Templates'],['prompts','Prompts'],['council','Counsel Advice'],['designs','DESIGN.md'],['extras','Extras']];
export default function ComposerAddMenu({api,connections=[],projectId,onFiles,onLibrary,onContext,onSkill,onProjects,onImages}){
 const [open,O]=useState(false),[view,V]=useState(null),[items,I]=useState([]),[query,Q]=useState(''),[busy,B]=useState(false),[error,E]=useState(''),[cursor,C]=useState(null);
 const root=useRef(null),trigger=useRef(null),request=useRef(0);
 useEffect(()=>{if(!open)return;const outside=e=>{if(!root.current?.contains(e.target))O(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 useEffect(()=>{request.current++;I([]);Q('');C(null);E('');if(!view)return;void load(view,'');},[view]);
 async function load(target,term,more=false){const n=++request.current;B(true);E('');try{
  const result=target.kind==='library'?await api('library?kind='+target.id):target.kind==='skills'?await api('composer/context?project='+encodeURIComponent(projectId||'')):await api('connections/browse','POST',{id:target.id,query:term,cursor:more?cursor:''});
  if(n!==request.current)return;
  const next=target.kind==='skills'?result.skills:target.kind==='library'?result:result.items;
  I(old=>more?[...old,...next]:next);C(result.next||null);
 }catch(e){if(n===request.current)E(e.message);}finally{if(n===request.current)B(false);}}
 async function choose(item){B(true);E('');try{if(view.kind==='library')await onLibrary(await api('library/item?id='+item.id));else if(view.kind==='skills')onSkill(item.name);else{const detail=await api('connections/item','POST',{id:view.id,itemId:item.id});await onContext({name:detail.title||item.title,text:detail.text});}O(false);trigger.current?.focus();}catch(e){E(e.message);}finally{B(false);}}
 const shown=items.filter(item=>(item.title||item.name||'').toLowerCase().includes(query.toLowerCase()));
 return <div ref={root} className="composer-add">
  <button type="button" ref={trigger} className="icon-btn" aria-label="Add to message" aria-haspopup="dialog" aria-expanded={open} onClick={()=>{O(!open);V(null);}}><Plus size={20}/></button>
  {open&&<div className="composer-add-menu" role="dialog" aria-label="Add to message" onKeyDown={e=>{if(e.key==='Escape'){O(false);trigger.current?.focus();}if(['ArrowDown','ArrowUp'].includes(e.key)&&e.target.tagName!=='INPUT'){e.preventDefault();const buttons=[...e.currentTarget.querySelectorAll('button:not(:disabled)')];const i=buttons.indexOf(document.activeElement);buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}}}>
   {view?<><header><button type="button" aria-label="Back" onClick={()=>V(null)}><ArrowLeft size={17}/></button><b>{view.title}</b></header><form className="add-search" onSubmit={e=>{e.preventDefault();if(view.kind==='connection')void load(view,query);}}><Search size={15}/><input autoFocus placeholder="Search" aria-label="Search items" value={query} onChange={e=>Q(e.target.value)}/>{view.kind==='connection'&&<button type="submit" disabled={busy}>Search</button>}</form><div className="add-results">{shown.map((item,index)=><button type="button" key={item.id||item.name||index} disabled={busy} onClick={()=>choose(item)}><span><b>{item.title||item.name}</b><small>{item.description||item.subtitle}</small></span><Plus size={15}/></button>)}{!busy&&!shown.length&&<p>Nothing to add here yet.</p>}{cursor&&<button type="button" disabled={busy} onClick={()=>load(view,query,true)}>Load more</button>}</div></>:<>
    <small className="add-heading">Add</small><button type="button" onClick={()=>{onFiles();O(false);}}><FileUp size={18}/>Files and images</button><button type="button" onClick={()=>{onProjects();O(false);}}><FolderOpen size={18}/>Work in a project</button><button type="button" onClick={()=>{onImages();O(false);}}><Sparkles size={18}/>Generate image</button><button type="button" onClick={()=>V({kind:'skills',title:'Skills'})}><Sparkles size={18}/>Skills<ChevronRight size={15}/></button>
    {connections.some(c=>c.connected)&&<small className="add-heading">Connected plugins</small>}{connections.filter(c=>c.connected).map(c=><button type="button" key={c.id} onClick={()=>V({kind:'connection',id:c.id,title:c.name})}><Plug size={18}/>{c.name}<ChevronRight size={15}/></button>)}
    <small className="add-heading">Library</small>{sections.map(([id,title])=><button type="button" key={id} onClick={()=>V({kind:'library',id,title})}><BookOpen size={18}/>{title}<ChevronRight size={15}/></button>)}
   </>}{busy&&<p role="status">Loading…</p>}{error&&<p role="alert">{error}</p>}
  </div>}
 </div>;
}
