import React,{useEffect,useState} from 'react';
import {BookOpen,FileText,Code2,MessagesSquare,Compass,Images,MessageSquare,Plus,Search,Trash2,Download,Copy,Pencil} from 'lucide-react';
import {MessageMarkdown} from './DocumentPreview.jsx';
import DesignPreview from './DesignPreview.jsx';
import StyledExports from './StyledExports.jsx';
import {ReportPreview} from './DeepResearchPanel.jsx';
import './library.css';
import LibraryModal from './LibraryModal.jsx';
import {useIsMobile} from './mobileViewport.js';
import TemplatePreview from './TemplatePreview.jsx';

const sections=[
 ['reports','Reports',FileText,'Saved Deep Research reports'],
 ['templates','Templates',Code2,'Reusable HTML, CSS and JavaScript'],
 ['prompts','Prompt Library',MessagesSquare,'Prompts ready to reuse'],
 ['council','Counsel Advice',MessageSquare,'Saved Council conclusions'],
 ['designs','Designs.md',Compass,'Reusable design specifications'],
 ['extras','Extras',Images,'Photos, text and Markdown files']
];
const empty=kind=>({kind,title:'',description:'',tags:[],content:kind==='templates'?{html:'',css:'',js:''}:''});
function readFile(file){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,data:String(reader.result).split(',')[1]});reader.onerror=()=>reject(Error('Could not read file'));reader.readAsDataURL(file);});
}
function downloadText(name,text,type='text/plain'){
 const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function LibraryWorkspace({api}){
 const [kind,K]=useState('reports'),[items,I]=useState([]),[selected,S]=useState(null),[item,V]=useState(null);
 const [draft,D]=useState(null),[query,Q]=useState(''),[sources,U]=useState(null),[sourceId,F]=useState('');
 const [error,E]=useState(''),[notice,N]=useState(''),[busy,B]=useState(false);
 const [filePreview,W]=useState('');
 const mobile=useIsMobile();
 const current=sections.find(s=>s[0]===kind);
 async function load(){I(await api('library?kind='+kind));}
 useEffect(()=>{let live=true;api('library?kind='+kind).then(v=>{if(live)I(v);}).catch(e=>{if(live)E(e.message);});return()=>{live=false;};},[api,kind]);
 useEffect(()=>{if(!selected)return;let live=true;api('library/item?id='+selected).then(v=>{if(live)V(v);}).catch(e=>{if(live)E(e.message);});return()=>{live=false;};},[api,selected]);
 useEffect(()=>{
  W('');if(!item?.file?.mime.startsWith('text/'))return;
  const controller=new AbortController();
  fetch('/api/library/file?id='+item.id,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('File preview unavailable');return r.text();})
   .then(text=>{if(!controller.signal.aborted)W(text);}).catch(()=>{});
  return()=>controller.abort();
 },[item]);
 function switchKind(k){K(k);I([]);S(null);V(null);D(null);Q('');U(null);F('');E('');N('');}
 async function action(fn){B(true);E('');N('');try{await fn();}catch(e){E(e.message);}finally{B(false);}}
 function open(id){if(selected===id&&item)return;S(id);V(null);D(null);U(null);E('');N('');}
 function create(){D(empty(kind));S(null);V(null);U(null);E('');N('');}
 async function save(e){e.preventDefault();await action(async()=>{
  const payload={...draft,file:draft.file?.data?draft.file:undefined};
  const result=await api('library',draft.id?'PUT':'POST',payload);D(null);await load();S(result.id);V(result);N('Saved to Library.');
 });}
 async function importSources(){await action(async()=>{U(await api('library/sources?kind='+kind));F('');D(null);S(null);V(null);});}
 async function importSource(){await action(async()=>{const result=await api('library/import','POST',{kind,id:sourceId});U(null);await load();S(result.id);V(result);N('Saved to Library.');});}
 async function remove(){if(!item||!confirm('Delete this Library item?'))return;await action(async()=>{await api('library','DELETE',{id:item.id});S(null);V(null);await load();N('Item deleted.');});}
 async function copy(text){await action(async()=>{await navigator.clipboard.writeText(text);N('Copied to clipboard.');});}
 async function importText(file,field){
  if(!file)return;
  await action(async()=>{
   if(file.size>500000)throw Error('Text file must be 500 KB or smaller');
   const content=await file.text();
   D(old=>({...old,title:old.title||file.name,content:field?{...old.content,[field]:content}:content}));
  });
 }
 const shown=items.filter(i=>[i.title,i.description,...i.tags].join(' ').toLowerCase().includes(query.toLowerCase()));
 const editor=draft?(<form className="library-card library-form" onSubmit={save}>
     <h3>{draft.id?'Edit item':'New '+current[1]+' item'}</h3>
     <label>Title<input required maxLength={200} value={draft.title} onChange={e=>D({...draft,title:e.target.value})}/></label>
     <label>Description<input maxLength={1000} value={draft.description||''} onChange={e=>D({...draft,description:e.target.value})}/></label>
     <label>Tags<input placeholder="Comma-separated tags" value={draft.tags.join(',')} onChange={e=>D({...draft,tags:e.target.value.split(',')})}/></label>
     {kind==='templates'?['html','css','js'].map(k=><div key={k}><label>{k==='js'?'JavaScript':k.toUpperCase()}<textarea className="library-code" rows={7} value={draft.content[k]||''} onChange={e=>D({...draft,content:{...draft.content,[k]:e.target.value}})}/></label>
      <label>Import .{k} file<input type="file" accept={'.'+k+(k==='html'?',.htm':'')} onChange={e=>{importText(e.target.files?.[0],k);e.target.value='';}}/></label></div>):
      <label>{kind==='prompts'?'Prompt':kind==='designs'?'DESIGN.md content':'Content'}<textarea rows={10} value={draft.content||''} onChange={e=>D({...draft,content:e.target.value})}/></label>}
     {kind==='designs'&&<label>Import DESIGN.md<input type="file" accept=".md,.markdown,text/markdown" onChange={e=>{importText(e.target.files?.[0]);e.target.value='';}}/></label>}
     {kind==='extras'&&<label>Attach photo, TXT or Markdown (including SVG, up to 8 MB)<input type="file" accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.txt,.md,.markdown" onChange={e=>{const f=e.target.files?.[0];if(f)action(async()=>{if(f.size>8*1024*1024)throw Error('File must be 8 MB or smaller');const file=await readFile(f);D(old=>({...old,file,title:old.title||f.name}));});}}/> 
      {draft.file&&<small>{draft.file.name}</small>}</label>}
     <div className="library-actions"><button className="primary" disabled={busy}>Save item</button><button type="button" className="secondary" onClick={()=>D(null)}>Cancel</button></div>
    </form>):null;
 const detail=item&&selected===item.id?(<article className="library-card">
      <h3>{item.title}</h3>{item.description&&<p className="sub">{item.description}</p>}
      {!!item.tags.length&&<p className="sub">{item.tags.join(' · ')}</p>}
      <div className="library-actions"><button className="secondary" onClick={()=>D(structuredClone(item))}><Pencil size={14}/> Edit</button>
       <button className="secondary" disabled={busy} onClick={remove}><Trash2 size={14}/> Delete</button>
       {kind!=='templates'&&item.content&&<><button className="secondary" onClick={()=>copy(item.content)}><Copy size={14}/> Copy</button>
        <button className="secondary" onClick={()=>downloadText(kind==='designs'?'DESIGN.md':item.title.replace(/[\\/:*?"<>|]/g,'_')+'.md',item.content,'text/markdown')}><Download size={14}/> Download text</button></>}
       {kind==='reports'&&<a className="secondary" href={'/api/library/export?id='+item.id}><Download size={14}/> Download with assets</a>}
      </div>
      {typeof item.content==='string'&&item.content&&<div className="library-actions"><StyledExports kind="library" id={item.id}/></div>}
      {kind==='templates'?<TemplatePreview key={item.id} item={item} onCopy={copy} onDownload={downloadText}/>:
       item.content&&(kind==='reports'?<ReportPreview run={{report:item.content,mode:item.source?.mode,template:{format:item.source?.format}}}/>:kind==='designs'?<DesignPreview content={item.content}/>:kind==='prompts'?<pre className="library-prompt">{item.content}</pre>:<MessageMarkdown text={item.content}/>)}
      {item.file&&<div className="library-file">
       {item.file.mime.startsWith('image/')&&<img src={'/api/library/file?id='+item.id} alt={item.file.name}/>}
       {filePreview&&<><pre className="library-prompt">{filePreview.slice(0,100000)}</pre>{filePreview.length>100000&&<small>Preview shortened. Download the file for the full content.</small>}</>}
       <a className="secondary" href={'/api/library/file?id='+item.id+'&download=1'}><Download size={14}/> {item.file.name}</a>
      </div>}
     </article>):null;
 return <div className="page-pad library-page">
  <div className="page-heading"><div><h1><BookOpen size={25}/> Library</h1><p className="sub">Save and reuse material across your workspace.</p></div></div>
  <div className="library-layout">
   <nav className="library-sections" aria-label="Library sections">{sections.map(([id,label,Icon])=><button key={id} aria-current={kind===id?'page':undefined} onClick={()=>switchKind(id)}><Icon size={16}/>{label}</button>)}</nav>
   <main className="library-main">
    <header className="library-heading"><div><h2>{current[1]}</h2><p className="sub">{current[3]}</p></div>
     <button className="primary" onClick={create}><Plus size={15}/> New item</button></header>
    {['reports','council'].includes(kind)&&<button className="secondary" disabled={busy} onClick={importSources}>{kind==='reports'?'Save a research report':'Save a Council result'}</button>}
    {error&&<p role="alert" className="council-error">{error}</p>}{notice&&<p role="status" className="sub">{notice}</p>}
    {sources&&<div className="library-card"><label>Choose a saved result<select value={sourceId} onChange={e=>F(e.target.value)}><option value="">Select a result</option>{sources.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
     {!sources.length&&<p className="sub">No completed results are available.</p>}
     <div className="library-actions"><button className="primary" disabled={!sourceId||busy} onClick={importSource}>Save to Library</button><button className="secondary" onClick={()=>U(null)}>Cancel</button></div></div>}
    <div className="library-browser">
     <div className="library-list-pane">
     <label className="library-search"><Search size={16}/><input placeholder="Search this section" value={query} onChange={e=>Q(e.target.value)}/></label>
     <div className="library-items">{shown.map(i=><button key={i.id} className={selected===i.id?'selected':''} onClick={()=>open(i.id)}><strong>{i.title}</strong><small>{i.description||new Date(i.updated).toLocaleDateString()}</small></button>)}</div>
     {!shown.length&&<p className="sub">{query?'No matching items.':'Nothing saved here yet.'}</p>}
     </div>
     {!mobile&&<div className="library-detail-pane" key={`${selected||'new'}-${!!draft}`}>{draft?editor:detail||<p className="library-empty-detail">Select an item to preview it.</p>}</div>}
    </div>
    {mobile&&(draft||selected)&&<LibraryModal title={draft?(draft.id?'Edit item':'New item'):(item?.title||'Library item')} onClose={()=>{D(null);S(null);V(null);}}>
     {error&&<p role="alert" className="council-error">{error}</p>}
     {draft?editor:detail||<p role="status">Loading item…</p>}
    </LibraryModal>}
   </main>
  </div>
 </div>;
}
