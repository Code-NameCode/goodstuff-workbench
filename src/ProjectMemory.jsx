import React,{useState} from 'react';
import {Brain,Plus,Trash2,Pencil} from 'lucide-react';

export default function ProjectMemory({projectId,memory,api,onChange}){
 const [draft,setDraft]=useState(''),[editing,setEditing]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function update(action,values={}){
  setBusy(true);setError('');
  try{
   const next=await api('projects/memory','POST',{projectId,action,...values});
   onChange(next);
   if(action==='add'||action==='edit'){setDraft('');setEditing(null);}
  }catch(failure){setError(failure.message);}
  finally{setBusy(false);}
 }
 const current=memory||{enabled:true,entries:[]};
 return <section className="overview-section">
  <header><h2><Brain size={16} aria-hidden="true"/>Project memory</h2>
   <label className="repo-checkbox"><input type="checkbox" checked={current.enabled} disabled={busy} onChange={event=>update('toggle',{enabled:event.target.checked})}/> Learn and use memory</label>
  </header>
  <p className="sub">Preferences are saved when you explicitly ask the agent to remember them or add them here. Earlier sessions can be recalled when you ask about past work.</p>
  {error&&<p role="alert" className="overview-feedback">{error}</p>}
  {current.entries.length?<ul className="overview-list">{current.entries.map(entry=><li key={entry.id}>
   <span>{entry.text}<small>{entry.inactive?'Inactive · Edit to restore':entry.source==='learned'?'Saved from a session':'Added manually'}</small></span>
   <div className="overview-controls">
    <button type="button" className="text-btn" aria-label="Edit memory" disabled={busy} onClick={()=>{setEditing(entry.id);setDraft(entry.text);}}><Pencil size={14}/></button>
    <button type="button" className="text-btn" aria-label="Remove memory" disabled={busy} onClick={()=>update('remove',{entryId:entry.id})}><Trash2 size={14}/></button>
   </div>
  </li>)}</ul>:<p className="overview-empty sub">No memories yet.</p>}
  <form className="overview-form" onSubmit={event=>{event.preventDefault();update(editing?'edit':'add',{entryId:editing,text:draft});}}>
   <label>{editing?'Edit memory':'Add a preference or correction'}<textarea rows={2} maxLength={500} value={draft} onChange={event=>setDraft(event.target.value)} placeholder="For this project, prefer small focused changes."/></label>
   <div className="overview-controls"><button className="secondary" disabled={busy||!draft.trim()}><Plus size={14}/>{editing?'Save memory':'Add memory'}</button>
    {editing&&<button type="button" className="secondary" onClick={()=>{setEditing(null);setDraft('');}}>Cancel</button>}
    {!!current.entries.length&&<button type="button" className="text-btn" disabled={busy} onClick={()=>{if(confirm('Clear saved preferences and corrections for this project?'))update('clear');}}>Clear saved preferences</button>}
   </div>
  </form>
 </section>;
}
