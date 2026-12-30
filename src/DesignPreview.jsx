import React,{useMemo} from 'react';
import {load,JSON_SCHEMA} from 'js-yaml';
import {designSample} from './design-sample.js';
import latoUrl from '../public/fonts/Lato-Regular.ttf?url';
import serifUrl from '../public/fonts/SourceSerif.ttf?url';
import monoUrl from '../public/fonts/JetBrainsMono.ttf?url';
import interUrl from '../public/fonts/Inter-Regular.ttf?url';
const previewFonts=[['Lato',latoUrl],['Source Serif',serifUrl],['JetBrains Mono',monoUrl],['Inter',interUrl]].map(([family,url])=>`@font-face{font-family:'${family}';src:url('${url}');font-display:swap}`).join('');
import MarkdownPreview from './MarkdownPreview.jsx';

export function designParts(content){
 const match=String(content||'').match(/^\uFEFF?---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
 if(!match)return {body:content,tokens:[]};
 try{
  const data=load(match[1],{schema:JSON_SCHEMA});
  const tokens=[],seen=new Set();
  function collect(value,path,depth){
   if(tokens.length>=100||depth>5)return;
   if(value&&typeof value==='object'){
    if(seen.has(value))return;seen.add(value);
    for(const [key,v] of Object.entries(value))collect(v,[...path,key],depth+1);
   }else if(value!=null)tokens.push({name:path.join('.'),value:String(value).slice(0,200)});
  }
  collect(data,[],0);
  return {body:content.slice(match[0].length),tokens};
 }catch{return {body:content,tokens:[],error:'Design metadata could not be parsed. The original content is shown below.'};}
}
export default function DesignPreview({content}){
 const {body,tokens,error}=useMemo(()=>designParts(content),[content]);
 return <div className="design-preview">
  {error&&<p role="status" className="sub">{error}</p>}
  <section className="design-sample"><h4>Sample preview</h4><p className="sub">Recognized design tokens are applied to this sample. Missing values and low-contrast text use readable defaults. Prose rules remain in the document below.</p><iframe title="Design sample preview" sandbox="allow-same-origin" srcDoc={designSample(tokens,previewFonts)} style={{width:'100%',height:520,border:'1px solid var(--line)',borderRadius:12,marginBlock:12}}/></section>
  {!!tokens.length&&<section className="design-tokens"><h4>Design tokens</h4><div>{tokens.map(({name,value})=><div key={name}>
   {/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)&&<span className="design-swatch" style={{backgroundColor:value}}/>}
   <span><strong>{name}</strong><small>{value}</small></span>
  </div>)}</div></section>}
  <MarkdownPreview file="DESIGN.md" content={body} github/>
 </div>;
}
