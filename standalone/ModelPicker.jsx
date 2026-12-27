import React,{useState} from 'react';
import {Star} from 'lucide-react';

const storageKey='wb-standalone-model-favorites';
function readFavorites(){
 try{return JSON.parse(localStorage.getItem(storageKey)||'[]');}catch{return [];}
}

export default function ModelPicker({providers,selected,disabled,onChoose}){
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
  setTab(favorites.includes(next)?'favorites':'all');onChoose(next);
 }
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
