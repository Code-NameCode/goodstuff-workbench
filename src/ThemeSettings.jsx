import React,{useEffect,useState} from 'react';
import {themeFonts,themePresets,validTheme} from './themes.js';
import './theme-settings.css';

export default function ThemeSettings({themes,active,preview,select,save,remove,fail,appearance={},setAppearance,reset}){
 const [draft,setDraft]=useState(null),[error,setError]=useState('');
 useEffect(()=>()=>preview(null),[preview]);
 function edit(theme){setDraft({...theme});preview(theme);setError('');}
 function create(){const base=themes.find(t=>t.id===active)||themePresets[0];edit({...base,id:crypto.randomUUID(),name:'Custom theme'});}
 function change(key,value){
  const next={...draft,[key]:value};setDraft(next);
  if(validTheme(next))preview(next);
 }
 function cancel(){setDraft(null);preview(null);setError('');}
 function commit(event){
  event.preventDefault();if(!validTheme(draft)){setError('Enter a name and valid theme values.');return;}
  try{save({...draft,name:draft.name.trim()});cancel();}catch(e){fail(e);}
 }
 return <section className="theme-settings"><h2>Appearance</h2>
  <p className="sub">Choose a theme or create one with your own colors and typography.</p>
  <div className="appearance-controls">
   <label>Reading font<select value={appearance.font||''} onChange={e=>setAppearance({font:e.target.value})}><option value="">Use theme font</option>{themeFonts.filter(f=>f.name!=='Custom').map(f=><option key={f.name} value={f.name}>{f.name}</option>)}</select></label>
   <div className="font-samples">{themeFonts.filter(f=>!['Custom','System'].includes(f.name)).map(f=><button type="button" key={f.name} aria-pressed={appearance.font===f.name} style={{fontFamily:f.css}} onClick={()=>setAppearance({font:f.name})}><b>{f.name}</b><span>The quick brown fox · 012345</span></button>)}</div>
   <label>Text size · {appearance.size||themes.find(t=>t.id===active)?.size||14}px<input type="range" min="12" max="22" value={appearance.size||themes.find(t=>t.id===active)?.size||14} onChange={e=>setAppearance({size:Number(e.target.value)})}/></label>
   {['composer','chat'].map(kind=><fieldset key={kind}><legend>{kind==='composer'?'Composer width':'Chat width'}</legend><div className="width-options">{['small','medium','wide'].map(width=><button type="button" key={width} aria-pressed={appearance[kind+'Width']===width} onClick={()=>setAppearance({[kind+'Width']:width})}>{width[0].toUpperCase()+width.slice(1)}</button>)}</div></fieldset>)}
   <button type="button" className="secondary" onClick={()=>{reset();cancel();}}>Reset to default</button>
  </div>
  <div className="theme-list">{themes.map(theme=><div className="theme-row" key={theme.id}>
   <button type="button" className="theme-choice" aria-pressed={active===theme.id} onClick={()=>{try{select(theme.id);cancel();}catch(e){fail(e);}}}>
    <span className="theme-swatch" style={{background:theme.background,borderColor:theme.accent}}><i style={{background:theme.accent}}/></span>
    <span>{theme.name}</span>{active===theme.id&&<small>Active</small>}
   </button>
   {!themePresets.some(p=>p.id===theme.id)&&<><button type="button" onClick={()=>edit(theme)}>Edit</button>
    <button type="button" onClick={()=>{if(confirm('Delete '+theme.name+'?')){try{remove(theme.id);cancel();}catch(e){fail(e);}}}}>Delete</button></>}
  </div>)}</div>
  {!draft?<button type="button" className="secondary" onClick={create}>Create custom theme</button>:
   <form className="theme-form" onSubmit={commit}>
    <h2>{themes.some(t=>t.id===draft.id)?'Edit theme':'New theme'}</h2>
    <label>Theme name<input value={draft.name} required maxLength={60} onChange={e=>change('name',e.target.value)}/></label>
    <div className="theme-color-grid">{[['accent','Accent color'],['background','Background color'],['text','Text color']].map(([key,label])=>
     <div className="theme-color-field" key={key}><label htmlFor={'theme-color-'+key}>{label}</label><span>
      <input id={'theme-color-'+key} type="color" value={/^#[0-9a-f]{6}$/i.test(draft[key])?draft[key]:'#000000'} onChange={e=>change(key,e.target.value)}/>
      <input aria-label={label+' hex'} className="theme-hex" value={draft[key]} required pattern="#[0-9a-fA-F]{6}" maxLength={7} onChange={e=>change(key,e.target.value)}/>
     </span></div>)}</div>
    <label>Font family<select value={draft.font} onChange={e=>change('font',e.target.value)}>{themeFonts.map(f=><option key={f.name}>{f.name}</option>)}</select></label>
    {draft.font==='Custom'&&<label>Installed font name<input required maxLength={80} value={draft.customFont||''} placeholder="e.g. Arial" onChange={e=>change('customFont',e.target.value)}/></label>}
    <label>Font size · {draft.size}px<input type="range" min="12" max="22" step="1" value={draft.size} onChange={e=>change('size',Number(e.target.value))}/></label>
    <p className="sub">Changes are previewed while editing.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="theme-actions"><button className="primary" type="submit">Save and apply</button><button className="secondary" type="button" onClick={cancel}>Cancel</button></div>
   </form>}
 </section>;
}
