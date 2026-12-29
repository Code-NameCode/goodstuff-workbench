import React,{lazy,Suspense,useEffect,useState} from 'react';
import {FileText,X,Download} from 'lucide-react';
import {OfficePreview,TextPreview} from './DocumentPreview.jsx';
import FileOpenActions from './FileOpenActions.jsx';
import FullscreenPreview from './FullscreenPreview.jsx';
import DeviceViewport,{ViewportSelector} from './DeviceViewport.jsx';
import SvgPreview from './SvgPreview.jsx';
import ChangePreview from './ChangePreview.jsx';
import {changePreview} from './change-preview.mjs';

const PDF=lazy(()=>import('./FilePDF.jsx'));

export function GeneratedChatImages({files,sessionId,onOpen}){
 return files.filter(file=>file.kind==='generated-image'&&!file.expired).map(file=>{
  const url='/api/session/file?'+new URLSearchParams({session:sessionId,file:file.id});
  return <figure className="generated-chat-image" key={file.id}>
   <button type="button" onClick={()=>onOpen(file)} aria-label="Preview generated image"><img src={url} alt="Generated image"/></button>
   <figcaption>{file.projectFile&&<span>Saved to {file.projectFile}</span>}<a href={url+'&download=1'} download={file.name}><Download size={15}/> Download</a></figcaption>
  </figure>;
 });
}
export function ChatFileCards({files,onOpen,sessionId}){
 files=files.filter(file=>file.kind!=='generated-image');
 if(!files.length)return null;
 return <div className="chat-asset-cards">{files.map((file,index)=><button type="button" className={file.kind==='capture'&&!file.expired?'chat-capture-card':undefined} key={file.id||index} disabled={file.expired} onClick={()=>onOpen(file)}>
  {file.kind==='capture'&&!file.expired&&sessionId?<img className="chat-capture-thumb" src={'/api/session/file?'+new URLSearchParams({session:sessionId,file:file.id})} alt=""/>:<FileText size={16}/>}<span><strong>{file.name}</strong><small>{file.expired?'Expired':file.kind==='capture'?'Webpage screenshot':file.kind==='artifact'?'Artifact':'Attachment'}</small></span>
 </button>)}</div>;
}
export default function ChatFilePreview({sessionId,file,close,api,fail}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 const [viewport,setViewport]=useState('desktop');
 const responsive=['html','markdown'].includes(file.format);
 const url='/api/session/file?'+new URLSearchParams({session:sessionId,file:file.id});
 useEffect(()=>{
  const request=new AbortController();
  setData(null);setError('');
  if(!['office','text','html','markdown','legacy'].includes(file.format))return ()=>request.abort();
  if(file.format==='legacy'){setData(file.text);return ()=>request.abort();}
  (async()=>{
   try{
    const response=await fetch(url,{signal:request.signal});
    if(!response.ok)throw Error('This file could not be opened');
    setData(file.format==='office'?await response.json():await response.text());
   }catch(error){if(!request.signal.aborted)setError(error.message);}
  })();
  return ()=>request.abort();
 },[url,file.format,file.text]);
 return <div className="overlay chat-asset-overlay" onMouseDown={close}>
  <FullscreenPreview title={file.name} className="chat-asset-view" dialog header={control=><header>
   <FileText size={17}/><h2>{file.name}</h2>{responsive&&<ViewportSelector value={viewport} onChange={setViewport}/>} {control}<button autoFocus className="icon-btn" aria-label="Close file preview" onClick={close}><X size={17}/></button>
  </header>}>
   {file.kind==='artifact'&&!file.expired&&<FileOpenActions target={{sessionId,fileId:file.id}} api={api} fail={fail}/>}
   <div className="chat-asset-content">
    {error?<p role="alert">{error}</p>:file.format==='pdf'?<Suspense fallback={<p>Loading PDF…</p>}><PDF file={file.name} fileUrl={url}/></Suspense>
    :file.format==='image'?(/\.svg$/i.test(file.name)?<SvgPreview key={file.id} url={url} name={file.name}/>:<img className="chat-asset-image" src={url} alt={file.name}/>)
    :file.format==='video'?<video controls src={url} aria-label={file.name}/>
    :file.format==='audio'?<audio controls src={url} aria-label={file.name}/>
    :data===null?<p>Loading preview…</p>
    :file.format==='office'?<OfficePreview doc={{...data,path:file.name}}/>
    :responsive?<DeviceViewport mode={viewport}><TextPreview file={file.name} content={data}/></DeviceViewport>
    :typeof data==='string'&&changePreview(data)?<ChangePreview text={data}/>
    :<pre>{data}</pre>}
   </div>
  </FullscreenPreview>
 </div>;
}
