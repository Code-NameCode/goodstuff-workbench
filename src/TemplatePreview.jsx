import React,{useMemo,useState} from 'react';
import {Code2,Eye,RefreshCw} from 'lucide-react';
import {templateDocument} from './template-preview.js';

export default function TemplatePreview({item,onCopy,onDownload}){
 const [tab,T]=useState('preview'),[revision,R]=useState(0);
 const doc=useMemo(()=>templateDocument(item.content),[item.content]);
 const files=['html','css','js'].filter(k=>item.content?.[k]);
 return <section className="template-preview" aria-label="Template viewer">
  <div className="template-preview-toolbar"><div className="template-preview-tabs" aria-label="Template view">
   <button type="button" aria-pressed={tab==='preview'} onClick={()=>T('preview')}><Eye size={15}/> Preview</button>
   <button type="button" aria-pressed={tab==='code'} onClick={()=>T('code')}><Code2 size={15}/> Code</button>
  </div>{tab==='preview'&&<button type="button" className="secondary" onClick={()=>R(n=>n+1)}><RefreshCw size={14}/> Refresh</button>}</div>
  {tab==='preview'?<><p className="sub">HTML, CSS and JavaScript run in an isolated preview. External requests are disabled.</p>
   <iframe key={revision} className="template-preview-frame" title="Rendered template preview" sandbox="allow-scripts" srcDoc={doc}/></>:
   files.length?files.map(k=><section className="library-code-block" key={k}><header><b>{k.toUpperCase()}</b>
    <button type="button" className="secondary" onClick={()=>onCopy(item.content[k])}>Copy</button>
    <button type="button" className="secondary" onClick={()=>onDownload(item.title+'.'+k,item.content[k])}>Download</button></header>
    <pre><code>{item.content[k]}</code></pre></section>):<p className="sub">This template has no code yet.</p>}
 </section>;
}
