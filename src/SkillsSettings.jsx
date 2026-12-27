import React,{useEffect,useId,useState} from 'react';
import {Plus,BookOpen} from 'lucide-react';

const empty={name:'',description:'',instructions:'',enabled:true};

export default function SkillsSettings({api,fail,onUse}){
 const [items,setItems]=useState(null),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[loadError,setLoadError]=useState('');
 const instructionsId=useId();
 useEffect(()=>{
  let active=true;
  api('skills').then(items=>{if(active)setItems(items);}).catch(error=>{if(active)setLoadError(error.message);});
  return()=>{active=false;};
 },[api]);
 function field(key,value){setDraft(current=>({...current,[key]:value}));}
 async function mutate(method,values){
  setBusy(true);
  try{
   const saved=await api('skills',method,values);
   setItems(current=>method==='DELETE'?current.filter(item=>item.id!==values.id):method==='POST'?[...current,saved]:current.map(item=>item.id===saved.id?saved:item));
   if(method!=='PATCH'||draft?.id===values.id)setDraft(null);
  }catch(error){fail(error);}
  finally{setBusy(false);}
 }
 function remove(skill){
  if(window.confirm(`Delete /${skill.name} from your skill library?`))mutate('DELETE',{id:skill.id,revision:skill.revision});
 }
 return <section className="skills-settings">
  <div className="skills-heading"><h2>Skills</h2><button type="button" className="primary" disabled={busy||!items||!!draft} onClick={()=>setDraft({...empty})}><Plus size={15}/> Add skill</button></div>
  <div className="skill-manager-row"><BookOpen size={17} aria-hidden="true"/><div><b>/skill</b><p>Describe a skill in the composer and the agent will save it here for future chats.</p></div><button type="button" className="secondary" onClick={onUse}>Use in composer</button></div>
  {draft&&<form className="skill-editor" onSubmit={event=>{event.preventDefault();mutate(draft.id?'PATCH':'POST',draft);}}>
   <h3>{draft.id?'Edit skill':'Add skill'}</h3>
   <label>Skill name<input required maxLength={64} value={draft.name} onChange={event=>field('name',event.target.value)} placeholder="release-review"/></label>
   <label>Description<input required maxLength={240} value={draft.description} onChange={event=>field('description',event.target.value)}/></label>
   <div className="skill-instructions"><label htmlFor={instructionsId}>Instructions</label><textarea id={instructionsId} required maxLength={32000} rows={8} value={draft.instructions} onChange={event=>field('instructions',event.target.value)}/></div>
   <label className="skill-check"><input type="checkbox" checked={draft.enabled} onChange={event=>field('enabled',event.target.checked)}/> Enabled</label>
   <div className="skill-buttons"><button className="primary" disabled={busy}>Save skill</button><button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button></div>
  </form>}
  {loadError?<p role="alert">{loadError}</p>:!items?<p className="sub">Loading skills…</p>:!items.length?<p className="sub">No custom skills yet.</p>:<ul className="skills-list">
   {[...items].sort((a,b)=>a.name.localeCompare(b.name)).map(skill=><li key={skill.id} className="skill-manager-row">
    <div><b>/{skill.name}</b><p>{skill.description}</p></div>
    <div className="skill-buttons">
     <label className="skill-check"><input type="checkbox" aria-label={'Enable /'+skill.name} checked={skill.enabled} disabled={busy||!!draft} onChange={event=>mutate('PATCH',{id:skill.id,revision:skill.revision,enabled:event.target.checked})}/> Enabled</label>
     <button type="button" className="secondary" aria-label={'Edit /'+skill.name} disabled={busy||!!draft} onClick={()=>setDraft({...skill})}>Edit</button>
     <button type="button" className="secondary" aria-label={'Delete /'+skill.name} disabled={busy||!!draft} onClick={()=>remove(skill)}>Delete</button>
    </div>
   </li>)}
  </ul>}
 </section>;
}

export function SkillProposal({proposal,sessionId,api,refresh,fail}){
 const [busy,setBusy]=useState(false);
 const {operation,skill,targetName,status}=proposal;
 const title=operation==='create'?`Create /${skill.name}`:operation==='delete'?`Delete /${targetName}`:targetName===skill.name?`Update /${targetName}`:`Rename /${targetName} to /${skill.name}`;
 async function resolve(action){
  setBusy(true);
  try{await api('skills/proposal','POST',{sessionId,proposalId:proposal.id,action});await refresh();}
  catch(error){fail(error);}
  finally{setBusy(false);}
 }
 return <section className="skill-proposal" aria-label="Proposed skill change">
  <h3>{title}</h3>
  {status==='pending'?<>
   {skill&&<><p>{skill.description} · {skill.enabled?'Enabled':'Disabled'}</p><details><summary>Review instructions</summary><pre>{skill.instructions}</pre></details></>}
   <div className="skill-buttons"><button type="button" className="primary" disabled={busy} onClick={()=>resolve('apply')}>{operation==='delete'?'Delete skill':'Save skill'}</button><button type="button" className="secondary" disabled={busy} onClick={()=>resolve('discard')}>Discard</button></div>
  </>:<p className="sub">{status==='applied'?'Saved to your skill library.':'Discarded.'}</p>}
 </section>;
}
