import React,{useState} from 'react';
import {Star,ChevronDown,Check} from 'lucide-react';
import MobileDialog from '../src/MobileDialog.jsx';
import {useIsMobile} from '../src/mobileViewport.js';

const storageKey='wb-standalone-model-favorites';
function readFavorites(){
 try{return JSON.parse(localStorage.getItem(storageKey)||'[]');}catch{return [];}
}

export default function ModelPicker({providers,selected,disabled,onChoose}){
 const mobile=useIsMobile();
 const [open,setOpen]=useState(false);
 const [favorites,setFavorites]=useState(readFavorites);
 const value=JSON.stringify([selected.id,selected.model]);
 const [tab,setTab]=useState(()=>readFavorites().includes(value)?'favorites':'all');
 const options=providers.filter(p=>p.enabled!==false).flatMap(p=>
  (p.models?.length?p.models:[p.model]).filter(Boolean).map(model=>({
   value:JSON.stringify([p.id,model]),label:p.name+' · '+model
  })));
 const starred=favorites.includes(value);
 function toggle(){
  const next=starred?favorites.filter(v=>v!==value):[...favorites,value];
  setFavorites(next);localStorage.setItem(storageKey,JSON.stringify(next));
  setTab(starred?'all':'favorites');
 }
 function choose(next){
  setTab(favorites.includes(next)?'favorites':'all');onChoose(next);setOpen(false);
 }
 if(mobile)return <div className="standalone-model-picker mobile-model-picker">
  <button type="button" className="mobile-model-trigger" aria-label="Choose model" aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onPointerDown={e=>{if(document.activeElement?.matches('textarea'))e.preventDefault();}} onClick={e=>{e.currentTarget.focus({preventScroll:true});setOpen(true);}}><span>{selected.name} · {selected.model||'Choose model'}</span><ChevronDown size={15}/></button>
  {open&&<MobileDialog title="Choose model" onClose={()=>setOpen(false)}>
   <div className="mobile-model-tabs"><button type="button" aria-pressed={tab==='all'} onClick={()=>setTab('all')}>All models</button><button type="button" aria-pressed={tab==='favorites'} onClick={()=>setTab('favorites')}><Star size={15}/> Favorites</button></div>
   <div className="mobile-model-options">{options.filter(o=>tab==='all'||favorites.includes(o.value)).map(o=><button type="button" key={o.value} aria-pressed={o.value===value} onClick={()=>choose(o.value)}><span>{o.label}</span>{o.value===value&&<Check size={18}/>}</button>)}{tab==='favorites'&&!favorites.length&&<p>No favorite models yet.</p>}</div>
   <button type="button" className="mobile-model-favorite" disabled={!selected.model} onClick={toggle}><Star size={16} fill={starred?'currentColor':'none'}/> {starred?'Remove current favorite':'Favorite current model'}</button>
  </MobileDialog>}
 </div>;
 return <div className="standalone-model-picker">
  <div className="model-tabs" aria-label="Model filters">
   <button type="button" aria-pressed={tab==='all'} onClick={()=>setTab('all')}>All models</button>
   <button type="button" aria-pressed={tab==='favorites'} onClick={()=>setTab('favorites')}><Star size={13}/> Favorites</button>
  </div>
  <div className="model-select-row">
   <select aria-label="Active provider" disabled={disabled} value={value} onChange={e=>choose(e.target.value)}>
    {tab==='favorites'&&!starred&&<option value={value} disabled>Choose a favorite</option>}
    {options.filter(o=>tab==='all'||favorites.includes(o.value)).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
   </select>
   <button type="button" className="button secondary" aria-label="Favorite current model" aria-pressed={starred} disabled={disabled||!selected.model} onClick={toggle}><Star size={16} fill={starred?'currentColor':'none'}/></button>
  </div>
 </div>;
}
