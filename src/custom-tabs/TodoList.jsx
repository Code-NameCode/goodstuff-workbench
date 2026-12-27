import React,{useState} from 'react';
import {Plus,Trash2} from 'lucide-react';
const uid=()=>crypto.randomUUID();
function Task({item,save,remove}){
 const [text,setText]=useState(item.text);
 const [fields,setFields]=useState({status:item.status,priority:item.priority});
 React.useEffect(()=>setText(item.text),[item.text]);
 React.useEffect(()=>setFields({status:item.status,priority:item.priority}),[item.status,item.priority]);
 function change(patch){setFields(old=>({...old,...patch}));save(patch).then(ok=>{if(!ok)setFields({status:item.status,priority:item.priority});});}
 return <div className="custom-task">
  <input type="checkbox" aria-label={'Complete '+item.text} checked={fields.status==='done'} onChange={e=>change({status:e.target.checked?'done':'todo'})}/>
  <input aria-label="Task text" value={text} maxLength={4000} onChange={e=>setText(e.target.value)} onBlur={()=>{if(text.trim()&&text!==item.text)save({text:text.trim()});else setText(item.text);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
  <select aria-label="Priority" value={fields.priority} onChange={e=>change({priority:e.target.value})}>{['low','medium','high'].map(v=><option key={v}>{v}</option>)}</select>
  <select aria-label="Status" value={fields.status} onChange={e=>change({status:e.target.value})}>{['todo','in-progress','done'].map(v=><option key={v}>{v}</option>)}</select>
  <button type="button" aria-label="Delete task" onClick={remove}><Trash2 size={15}/></button>
 </div>;
}
export default function TodoList({tab,operate}){
 const [draft,setDraft]=useState('');
 const upsert=(item,patch)=>operate([{collection:'items',action:'upsert',item:{id:item.id,...patch}}]);
 return <div className="custom-todo"><h2>{tab.name}</h2>
  <form onSubmit={e=>{e.preventDefault();if(!draft.trim())return;const value=draft.trim();operate([{collection:'items',action:'upsert',item:{id:uid(),text:value,priority:'medium',status:'todo'}}]).then(ok=>{if(ok)setDraft('');});}}>
   <input aria-label="New task" placeholder="Add a task" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={4000}/><button disabled={!draft.trim()}><Plus size={16}/> Add</button>
  </form>
  {tab.state.items.map(item=><Task key={item.id} item={item} save={patch=>upsert(item,patch)} remove={()=>operate([{collection:'items',action:'remove',id:item.id}])}/>)}
  {!tab.state.items.length&&<p>No tasks yet.</p>}
 </div>;
}
