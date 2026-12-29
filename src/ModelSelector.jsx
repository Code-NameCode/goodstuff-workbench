import React,{useEffect,useRef,useState} from 'react';
import {Check,ChevronDown,Search,Star} from 'lucide-react';
import MobileDialog from './MobileDialog.jsx';
import {useIsMobile} from './mobileViewport.js';

export default function ModelSelector({agent,agents,model,models,changeAgent,changeModel,canChangeAgent,effort,onEffort,onConfigure}){
 const mobile=useIsMobile();
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState('all');
 const [limit,setLimit]=useState(150);
 const [favorites,setFavorites]=useState(()=>{
  try{return JSON.parse(localStorage.getItem('wb-model-favorites')||'[]');}catch{return [];}
 });
 const root=useRef(null),trigger=useRef(null);
 const agentName=agents.find(item=>item.id===agent)?.name||'Codex';
 const label=models.find(item=>item.id===model)?.label||model||agentName;
 const provider=id=>id.includes('/')?id.split('/')[0]:agentName;
 const key=id=>agent+':'+id;
 const choices=[{id:'',label:'Agent default'},...models];
 if(model&&!choices.some(item=>item.id===model))choices.push({id:model,label:model});
 const providers=[...new Set(choices.filter(item=>item.id).map(item=>provider(item.id)))];
 const displayed=choices.filter(item=>(filter==='all'||(filter==='favorites'?favorites.includes(key(item.id)):provider(item.id)===filter))&&(item.label+' '+item.id).toLowerCase().includes(query.trim().toLowerCase()));
 useEffect(()=>{setLimit(150);},[query,filter,agent]);
 function toggleFavorite(id){
  const entry=key(id);
  const next=favorites.includes(entry)?favorites.filter(item=>item!==entry):[...favorites,entry];
  setFavorites(next);localStorage.setItem('wb-model-favorites',JSON.stringify(next));
  if(next.includes(entry))localStorage.setItem('wb-model-favorite-tab-'+agent,'true');
  else if(!next.some(item=>item.startsWith(agent+':')))localStorage.removeItem('wb-model-favorite-tab-'+agent);
 }
 useEffect(()=>{
  if(!open)return;
  const outside=event=>{if(!root.current?.contains(event.target)&&!event.target.closest('.mobile-dialog-panel'))setOpen(false);};
  const escape=event=>{if(event.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 function pick(id){
  if(id&&favorites.includes(key(id)))localStorage.setItem('wb-model-favorite-tab-'+agent,'true');
  else if(id)localStorage.removeItem('wb-model-favorite-tab-'+agent);
  changeModel(id);setOpen(false);if(id!=='__custom')trigger.current?.focus();
 }
 const contents=<>
   <div className="model-search"><Search size={15}/><input autoFocus={!mobile} aria-label="Search models" placeholder="Search models" value={query} onChange={event=>setQuery(event.target.value)}/><select aria-label="Agent runtime" disabled={!canChangeAgent} value={agent} onChange={event=>{changeAgent(event.target.value);setFilter('all');}}>{agents.map(item=><option key={item.id} value={item.id}>{item.name}{item.installed?'':' (unavailable)'}</option>)}</select></div>
   <div className="model-browser">
    <nav aria-label="Model filters"><button aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>All models</button><button aria-pressed={filter==='favorites'} onClick={()=>setFilter('favorites')}><Star size={12}/>Favorites</button>{providers.map(name=><button key={name} aria-pressed={filter===name} title={name} onClick={()=>setFilter(name)}>{name}</button>)}</nav>
    <div className="model-results" aria-label="Models">
     {displayed.slice(0,limit).map(item=><div className={'model-result '+(model===item.id?'chosen':'')} key={item.id}>
      <button className="model-choice" aria-pressed={model===item.id} title={item.id||'Let the agent choose'} onClick={()=>pick(item.id)}><span>{item.label}</span>{model===item.id&&<Check size={13}/>}</button>
      {item.id&&<button className="model-star" aria-label={'Favorite '+item.label} aria-pressed={favorites.includes(key(item.id))} onClick={()=>toggleFavorite(item.id)}><Star size={14} fill={favorites.includes(key(item.id))?'currentColor':'none'}/></button>}
     </div>)}
     {!displayed.length&&<p className="sub">No matching models</p>}
     {displayed.length>limit&&<button type="button" className="text-btn" onClick={()=>setLimit(n=>n+150)}>Show more models</button>}
    </div>
   </div>
   <div className="model-footer">{agent==='pi'?<button className="text-btn" onClick={()=>{setOpen(false);onConfigure?.();}}>Configure providers</button>:<button className="text-btn" onClick={()=>pick('__custom')}>Enter model ID</button>}{['codex','pi'].includes(agent)&&<label>Effort <select value={effort} onChange={event=>onEffort(event.target.value)}><option value="">Default</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="xhigh">Extra high</option></select></label>}</div>
 </>;
 return <div className="composer-picker model-picker runtime-picker" ref={root}>
  <button ref={trigger} className="picker-trigger" aria-label="Model and agent" aria-haspopup="dialog" aria-expanded={open} title={label} onPointerDown={e=>{if(mobile&&document.activeElement?.matches('textarea'))e.preventDefault();}} onClick={()=>{if(mobile)trigger.current?.focus({preventScroll:true});setQuery('');setFilter((model&&favorites.includes(key(model)))||(localStorage.getItem('wb-model-favorite-tab-'+agent)==='true'&&favorites.some(item=>item.startsWith(agent+':')))?'favorites':'all');setOpen(value=>!value);}}><span>{label}</span>{agent==='codex'&&effort&&<span className="effort-indicator">{effort}</span>}<ChevronDown size={12}/></button>
  {open&&(mobile?<MobileDialog title="Choose agent and model" onClose={()=>setOpen(false)}>{contents}</MobileDialog>:<div className="model-dialog" role="dialog" aria-label="Choose agent and model">{contents}</div>)}
 </div>;
}
