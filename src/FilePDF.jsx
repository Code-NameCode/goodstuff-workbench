import React,{useEffect,useRef,useState} from 'react';
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {ReferenceButton} from './ReferenceContext.jsx';

GlobalWorkerOptions.workerSrc=worker;

export default function FilePDF({projectId,file,fileUrl,initialPage=1}) {
 const [document,setDocument]=useState(null);
 const [page,setPage]=useState(initialPage);
 const [error,setError]=useState('');
 const [text,setText]=useState('');
 const canvas=useRef(null);
 useEffect(()=>{
  let alive=true;
  const task=getDocument({url:fileUrl||'/api/pdf/raw?project='+encodeURIComponent(projectId)+'&path='+encodeURIComponent(file),isEvalSupported:false});
  task.promise.then(pdf=>{
   if(alive){setPage(Math.min(initialPage,pdf.numPages));setDocument(pdf);}
  }).catch(reason=>{if(alive)setError(reason.message);});
  return ()=>{alive=false;task.destroy().catch(()=>{});};
 },[projectId,file,fileUrl,initialPage]);
 useEffect(()=>{
  if(!document)return;
  let alive=true,render;
  setText('');setError('');
  (async()=>{
   const current=await document.getPage(page);
   if(!alive)return;
   const dimensions=current.getViewport({scale:1});
   const viewport=current.getViewport({scale:Math.min(2,1400/Math.max(dimensions.width,dimensions.height))});
   const surface=canvas.current;
   surface.width=Math.ceil(viewport.width);surface.height=Math.ceil(viewport.height);
   render=current.render({canvas:surface,viewport});
   const content=await current.getTextContent();
   if(alive)setText(content.items.map(item=>(item.str||'')+(item.hasEOL?'\n':' ')).join('').trim());
   await render.promise;
  })().catch(reason=>{if(alive)setError(reason.message);});
  return ()=>{alive=false;render?.cancel();};
 },[document,page]);
 return <div className="pdf-view">
  <div className="panel-heading"><b>{file}</b><span className="spacer"/>{projectId&&text&&<ReferenceButton short draft={{projectId,kind:'pdf',title:file+' · page '+page,locator:{path:file,page},text}}/>}</div>
  <div className="pdf-controls">
   <button className="secondary" disabled={page<=1} onClick={()=>setPage(value=>value-1)}>Previous</button>
   <span>{document?'Page '+page+' of '+document.numPages:'PDF'}</span>
   <button className="secondary" disabled={!document||page>=document.numPages} onClick={()=>setPage(value=>value+1)}>Next</button>
  </div>
  {error&&<p className="panel-pad sub" role="alert">{error}</p>}
  {!document&&!error&&<p className="panel-pad sub">Loading PDF…</p>}
  <div className="pdf-canvas"><canvas ref={canvas} aria-label={'PDF page '+page} hidden={!document||!!error}/></div>
 </div>;
}
