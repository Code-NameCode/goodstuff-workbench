import React,{useMemo,useState} from 'react';
import {changePreview} from './change-preview.mjs';
import './change-preview.css';

export default function ChangePreview({text}){
 const preview=useMemo(()=>changePreview(text),[text]);
 const [context,C]=useState(true);
 if(!preview)return <pre className="change-plain">{text}</pre>;
 if(preview.unavailable)return <p className="sub">This change is too large to preview. Open the file to review it.</p>;
 return <section className="change-preview" aria-label="Change preview">
  <header><span className="change-added">+{preview.added} added</span><span className="change-removed">−{preview.removed} removed</span><button type="button" aria-pressed={context} onClick={()=>C(!context)}>{context?'Hide context':'Show context'}</button></header>
  {preview.hunks.map((h,i)=><div className="change-hunk" key={i}>
   <div className="change-location">Original line {h.oldStart} · Updated line {h.newStart}</div>
   <div className="change-scroll">{h.rows.filter(r=>context||r.type!==' ').map((r,j)=><div key={j} className={'change-line '+(r.type==='+'?'change-add':r.type==='-'?'change-remove':'')}>
    <span className="change-number">{r.old??''}</span><span className="change-number">{r.next??''}</span><span className="change-sign">{r.type===' '?'':r.type}</span><code>{r.text||' '}</code>
   </div>)}</div>
  </div>)}
 </section>;
}
