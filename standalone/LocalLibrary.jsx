import React,{useState} from 'react';
const key='wb-standalone-library';
function read(){try{return JSON.parse(localStorage.getItem(key)||'[]');}catch{return [];}}
export default function LocalLibrary({onUse}){
 const [items,I]=useState(read),[draft,D]=useState(null),[error,E]=useState('');
 function save(next){try{localStorage.setItem(key,JSON.stringify(next));I(next);E('');return true;}catch{E('Device storage is full.');return false;}}
 return <div className="local-library"><h1>Library</h1><p>Save reusable prompts and notes on this device.</p>
  {error&&<p role="alert">{error}</p>}
  {draft?<form onSubmit={e=>{e.preventDefault();const item={...draft,id:draft.id||crypto.randomUUID()};if(save([...items.filter(x=>x.id!==item.id),item]))D(null);}}>
   <label>Title<input required value={draft.title} onChange={e=>D({...draft,title:e.target.value})}/></label>
   <label>Content<textarea required rows={8} value={draft.content} onChange={e=>D({...draft,content:e.target.value})}/></label>
   <div><button className="button primary">Save</button><button className="button" type="button" onClick={()=>D(null)}>Cancel</button></div>
  </form>:<><button className="button secondary" onClick={()=>D({title:'',content:''})}>New item</button>
   {items.map(item=><article className="local-library-item" key={item.id}><strong>{item.title}</strong><p>{item.content}</p>
    <div><button className="button" onClick={()=>onUse(item.content)}>Use in chat</button><button className="button" onClick={()=>D(item)}>Edit</button>
     <button className="button" onClick={()=>{if(confirm('Delete this item?'))save(items.filter(x=>x.id!==item.id));}}>Delete</button></div></article>)}</>}
 </div>;
}
