import React,{useCallback,useEffect,useState,useRef,lazy,Suspense} from 'react';
import {FileText,FileCode,FileBox,RefreshCw,ChevronLeft,ChevronRight,BookOpen,Image,AlertTriangle,Check} from 'lucide-react';
import {useLiveDocument} from './useLiveDocument.jsx';
import FileOpenActions from './FileOpenActions.jsx';
import FullscreenPreview from './FullscreenPreview.jsx';
import DeviceViewport,{ViewportSelector} from './DeviceViewport.jsx';
import {OfficePreview,TextPreview,isRenderableText} from './DocumentPreview.jsx';
import SvgPreview from './SvgPreview.jsx';
import {ReferenceButton,useReferences,selectionDraft,dragReference} from './ReferenceContext.jsx';
const Editor=lazy(()=>import('./Editor.jsx').then(m=>({default:m.Editor})));
const kindIcon=kind=>kind==='pdf'?FileText:kind==='notebook'?BookOpen:FileCode;
export function PDFPreview({projectId,file,initialPage=1,api,fail}){
 const refs=useReferences(),[page,P]=useState(initialPage||1),[doc,D]=useState(null),[error,E]=useState(''),[selected,S]=useState(''),[imgError,IE]=useState(false),[revision,R]=useState(0);
 const textEl=useRef(null),lastVersion=useRef(null);
 const base='?project='+encodeURIComponent(projectId)+'&path='+encodeURIComponent(file)+'&page='+page;
 useEffect(()=>{let alive=true;D(null);E('');S('');IE(false);api('pdf/text'+base).then(d=>{if(alive)D(d)}).catch(e=>{if(alive)E(e.message)});return()=>{alive=false}},[base,revision]);
 useEffect(()=>{P(initialPage||1)},[file,initialPage]);
 useEffect(()=>{let live=true;lastVersion.current=null;const check=()=>api('files?project='+encodeURIComponent(projectId)+'&path='+encodeURIComponent(file)).then(d=>{if(live&&d.hash){if(lastVersion.current&&lastVersion.current!==d.hash)R(r=>r+1);lastVersion.current=d.hash;}}).catch(()=>{});check();const t=setInterval(check,2500);return()=>{live=false;clearInterval(t)}},[projectId,file,api]);
 const draft=()=>({projectId,kind:'pdf',title:file+' · page '+page,locator:{path:file,page},text:selected||doc?.text||''});
 const capture=()=>{const sel=window.getSelection();if(sel&&textEl.current?.contains(sel.anchorNode)&&textEl.current?.contains(sel.focusNode))S(sel.toString().trim());};
 return <div className="pdf-view"><div className="panel-heading"><FileText size={15}/><b>{file}</b><span className="spacer"/><button className="icon-btn" title="Refresh PDF" onClick={()=>R(r=>r+1)}><RefreshCw size={15}/></button>{doc?.text&&<ReferenceButton short draft={draft()}/>}</div>
 <div className="pdf-controls"><button className="icon-btn" aria-label="Previous PDF page" disabled={page<=1} onClick={()=>P(p=>p-1)}><ChevronLeft size={18}/></button><span>Page {page}{doc?' of '+doc.pages:''}</span><button className="icon-btn" aria-label="Next PDF page" disabled={!doc||page>=doc.pages} onClick={()=>P(p=>p+1)}><ChevronRight size={18}/></button><span className="spacer"/><a href={'/api/pdf/raw'+base} target="_blank" rel="noreferrer">Open PDF</a></div>
 {error?<div className="pdf-fallback"><p className="panel-pad sub">{error} You can still open the PDF for visual review.</p><iframe title="PDF document" src={'/api/pdf/raw'+base+'#page='+page}/></div>:<div className="pdf-split">
 <div className="pdf-canvas">{!imgError?<img alt={'PDF page '+page} src={'/api/pdf/page'+base+'&revision='+revision} onError={()=>IE(true)}/>:<p className="sub">Page image unavailable. Open the PDF above.</p>}</div>
 <div className="pdf-passage"><div className="panel-heading"><b>Selectable text</b><span className="spacer"/>{doc?.text&&<ReferenceButton draft={draft()}>Send selection</ReferenceButton>}</div><div ref={textEl} className="pdf-text" onMouseUp={capture} onKeyUp={capture} onContextMenu={e=>{capture();if(doc?.text)refs.menu(e,{...draft(),text:window.getSelection()?.toString().trim()||doc.text})}}>{doc?doc.text||'This page has no searchable text. A scanned PDF requires OCR.':'Extracting text…'}</div></div>
 </div>}
 </div>
}
function Notebook({doc,change,projectId}){
 const refs=useReferences();let n;try{n=JSON.parse(doc.content)}catch{return <p className="panel-pad sub">Notebook JSON is invalid. Open it in Files to repair it.</p>}
 if(!Array.isArray(n.cells))return <p className="panel-pad sub">This is not a valid Jupyter notebook.</p>;
 function edit(i,text){const next=JSON.parse(doc.content);next.cells[i].source=text.split(/(?<=\n)/);change(JSON.stringify(next,null,2)+'\n')}
 return <div className="pane-scroll notebook-cells">{n.cells.map((cell,i)=>{const text=Array.isArray(cell.source)?cell.source.join(''):String(cell.source||'');const draft={projectId,kind:'artifact',title:doc.path+' · cell '+(i+1),locator:{path:doc.path,cell:i},text};return <div key={i} className="notebook-cell"><div className="notebook-heading"><small>{cell.cell_type||'cell'} · {i+1}</small><span className="spacer"/><ReferenceButton short draft={draft}/></div><textarea aria-label={'Notebook cell '+(i+1)} value={text} rows={Math.min(12,Math.max(3,text.split('\n').length))} onChange={e=>edit(i,e.target.value)} onContextMenu={e=>{const el=e.currentTarget;refs.menu(e,{...draft,text:el.value.slice(el.selectionStart,el.selectionEnd)||text})}}/></div>})}</div>
}
export default function ArtifactPanel({project,tab,api,fail,update,active,setFullscreenArtifact,onlyPdf=false}){
 const refs=useReferences(),[items,I]=useState([]),[selected,S]=useState(tab.file||''),[selection,SS]=useState(null);
 const [source,setSource]=useState(false);
 const live=useLiveDocument({projectId:project.id,tabId:tab.id,api,fail});
 const doc=live.doc;
 const renderable=isRenderableText(doc?.path);
 const viewport=tab.viewport||'desktop';
 const onExpandedChange=useCallback(expanded=>{
  setFullscreenArtifact(current=>expanded?tab.id:current===tab.id?null:current);
 },[setFullscreenArtifact,tab.id]);
 async function list(){try{I(await api('artifacts?project='+encodeURIComponent(project.id)))}catch(e){fail(e)}}
 useEffect(()=>{list();const timer=setInterval(list,5000);return()=>clearInterval(timer)},[project.id]);
 async function open(path){if(await live.open(path)){S(path);SS(null);setSource(false);update({file:path})}}
 useEffect(()=>{if(tab.file&&tab.file!==doc?.path)open(tab.file)},[tab.file,project.id]);
 const shown=items.filter(i=>!onlyPdf||i.kind==='pdf');
 return <div className="file-panel"><div className="panel-heading">{onlyPdf?<FileText size={16}/>:<FileBox size={16}/>}<b>{onlyPdf?'PDF previews':'Artifacts'}</b><span className="spacer"/><button className="icon-btn" aria-label="Refresh artifacts" onClick={list}><RefreshCw size={15}/></button></div>
 <div className="artifact-list">{shown.length?shown.map(a=>{const Icon=kindIcon(a.kind);return <button className={'artifact-row '+(selected===a.path?'active':'')} key={a.path} onClick={()=>open(a.path)}><Icon size={16}/><span>{a.path}<small>{a.kind} · {Math.max(1,Math.round(a.size/1024))} KB</small></span></button>}):<p className="sub panel-pad">No {onlyPdf?'PDFs':'artifacts'} found in this project.</p>}</div>
 {doc?<FullscreenPreview title={doc.path} className="artifact-preview" active={active} onExpandedChange={onExpandedChange} header={control=><div className="artifact-preview-bar">
  <FileOpenActions target={{projectId:project.id,path:doc.path}} api={api} fail={fail}/>
  {renderable&&!source&&<ViewportSelector value={viewport} onChange={value=>update({viewport:value})}/>}<span className="spacer"/>{control}
 </div>}>
 {['word','spreadsheet'].includes(doc?.type)?<OfficePreview key={doc.path} doc={doc}/>:doc?.type==='pdf'?<PDFPreview key={doc.path} projectId={project.id} file={doc.path} initialPage={tab.pdfPage} api={api} fail={fail}/>:doc?.type==='image'?<div className="artifact-image">{/\.svg$/i.test(doc.path)?<SvgPreview key={doc.path} name={doc.path} url={'/api/image?project='+encodeURIComponent(project.id)+'&path='+encodeURIComponent(doc.path)}/>:<img alt={doc.path} src={'/api/image?project='+encodeURIComponent(project.id)+'&path='+encodeURIComponent(doc.path)}/>}</div>:doc?.type==='file'?<div className="editor-section"><div className="panel-heading"><FileCode size={15}/><b>{doc.path}</b><span className="spacer"/>{renderable&&<button type="button" className="secondary preview-toggle" onClick={()=>{setSource(value=>!value);SS(null);}}>{source?'Preview':'Source'}</button>}<ReferenceButton short draft={selectionDraft({projectId:project.id,kind:'artifact',path:doc.path,...(selection||{text:doc.content})})}/>{doc.dirty&&<button className="secondary" onClick={live.save}>Save</button>}{!doc.dirty&&<Check size={14}/>}</div>
 {doc.conflict&&<div className="conflict-banner"><AlertTriangle size={14}/> File changed on disk. <button onClick={live.reload}>Reload (discard draft)</button></div>}
 {renderable&&!source?<DeviceViewport mode={viewport}><TextPreview file={doc.path} content={doc.content} projectId={project.id} onOpen={open}/></DeviceViewport>: /\.ipynb$/i.test(doc.path)?<Notebook doc={doc} change={live.change} projectId={project.id}/>:<Suspense fallback={<p className="sub panel-pad">Loading editor…</p>}><Editor file={doc.path} content={doc.content} range={tab.range} onChange={live.change} onSelection={SS} onReference={r=>refs.publish(selectionDraft({projectId:project.id,kind:'artifact',path:doc.path,...r})).catch(()=>{})}/></Suspense>}
 </div>:null}
 </FullscreenPreview>:<div className="panel-pad sub">Select an artifact to inspect it alongside your agent.</div>}
 </div>
}
