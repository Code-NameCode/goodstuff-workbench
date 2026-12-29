import React,{useState} from 'react';
import {Search,Plus} from 'lucide-react';
import LibraryModal from '../src/LibraryModal.jsx';
import {useIsMobile} from '../src/mobileViewport.js';
import '../src/library.css';

const key='wb-standalone-library';
export function readLocalLibrary(){try{return JSON.parse(localStorage.getItem(key)||'[]');}catch{return [];}}

export default function LocalLibrary({onUse}){
 const mobile=useIsMobile();
 const [items,I]=useState(readLocalLibrary),[selected,S]=useState(null),[draft,D]=useState(null),[error,E]=useState(''),[query,Q]=useState('');
 const item=items.find(x=>x.id===selected);
 const shown=items.filter(x=>x.title.toLowerCase().includes(query.toLowerCase()));
 function save(next){try{localStorage.setItem(key,JSON.stringify(next));I(next);E('');return true;}catch{E('Device storage is full.');return false;}}
 function submit(e){e.preventDefault();const next={...draft,id:draft.id||crypto.randomUUID()};if(save([...items.filter(x=>x.id!==next.id),next])){D(null);S(next.id);}}
 function remove(){if(item&&confirm('Delete this item?')&&save(items.filter(x=>x.id!==item.id))){S(null);D(null);}}
 const editor=draft&&<form className="library-card library-form" onSubmit={submit}>
  <h3>{draft.id?'Edit item':'New item'}</h3>
  <label>Title<input required value={draft.title} onChange={e=>D({...draft,title:e.target.value})}/></label>
  <label>Content<textarea required rows={8} value={draft.content} onChange={e=>D({...draft,content:e.target.value})}/></label>
  <div className="library-actions"><button className="button primary">Save</button><button className="button" type="button" onClick={()=>D(null)}>Cancel</button></div>
 </form>;
 const detail=item&&<article className="library-card"><h3>{item.title}</h3><pre className="library-prompt">{item.content}</pre>
  <div className="library-actions"><button className="button" onClick={()=>onUse(item.content)}>Use in chat</button><button className="button" onClick={()=>D({...item})}>Edit</button><button className="button" onClick={remove}>Delete</button></div>
 </article>;
 return <div className="library-page local-library"><header className="library-heading"><div><h1>Library</h1><p className="sub">Save reusable prompts and notes on this device.</p></div>
  <button className="button primary" onClick={()=>{S(null);D({title:'',content:''});}}><Plus size={16}/> New item</button></header>
  {error&&<p role="alert">{error}</p>}
  <div className="library-browser"><div className="library-list-pane">
   <label className="library-search"><Search size={16}/><input placeholder="Search this section" value={query} onChange={e=>Q(e.target.value)}/></label>
   <div className="library-items">{shown.map(x=><button key={x.id} className={selected===x.id?'selected':''} onClick={()=>{S(x.id);D(null);}}><strong>{x.title}</strong><small>{x.content}</small></button>)}</div>
   {!shown.length&&<p className="sub">{query?'No matching items.':'Nothing saved here yet.'}</p>}
  </div>
  {!mobile&&<div className="library-detail-pane" key={`${selected||'new'}-${!!draft}`}>{editor||detail||<p className="library-empty-detail">Select an item to preview it.</p>}</div>}
  </div>
  {mobile&&(draft||item)&&<LibraryModal title={draft?(draft.id?'Edit item':'New item'):item.title} onClose={()=>{D(null);S(null);}}>{error&&<p role="alert">{error}</p>}{editor||detail}</LibraryModal>}
 </div>;
}
