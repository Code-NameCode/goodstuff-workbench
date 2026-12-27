import React,{useState} from 'react';
import {tabRegistry,tabIcons} from './registry.jsx';
export default function CreateTab({create}){
 const [type,setType]=useState(''),[name,setName]=useState(''),[description,setDescription]=useState(''),[icon,setIcon]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(e){
  e.preventDefault();setBusy(true);setError('');
  try{await create({name:name.trim()||undefined,type:type||undefined,description,icon:icon||undefined});}
  catch(e){setError(e.message);setBusy(false);}
 }
 return <form className="custom-create" onSubmit={submit}>
  <h2>Add New</h2><p>Create a persistent tab for this project.</p>
  <div className="custom-template-grid">{Object.entries(tabRegistry).map(([key,t])=>{const Icon=tabIcons[t.icon];return <button type="button" key={key} aria-pressed={type===key} onClick={()=>{setType(type===key?'':key);setIcon('');}}><Icon size={19}/>{t.label}</button>;})}</div>
  <label>Tab name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)} placeholder="Optional"/></label>
  <label>Describe the tab<textarea value={description} maxLength={8000} onChange={e=>setDescription(e.target.value)} placeholder="Describe the layout or add one note or task per line." rows={5}/></label>
  <small>Descriptions use the first enabled provider model when available. Without one, lines become notes or tasks.</small>
  <label>Icon<select value={icon} onChange={e=>setIcon(e.target.value)}><option value="">Template default</option>{Object.entries(tabIcons).map(([key])=><option key={key} value={key}>{key[0].toUpperCase()+key.slice(1)}</option>)}</select></label>
  {error&&<p role="alert">{error}</p>}<button disabled={busy||(!type&&!description.trim())}>{busy?'Creating…':'Create tab'}</button>
 </form>;
}
