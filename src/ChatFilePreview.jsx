import React,{lazy,Suspense,useEffect,useState} from 'react';
import {FileText,X} from 'lucide-react';
import {OfficePreview,TextPreview} from './DocumentPreview.jsx';
import FileOpenActions from './FileOpenActions.jsx';
import FullscreenPreview from './FullscreenPreview.jsx';

const PDF=lazy(()=>import('./FilePDF.jsx'));

export function ChatFileCards({files,onOpen}){
 if(!files.length)return null;
 return <div className="chat-asset-cards">{files.map((file,index)=><button type="button" key={file.id||index} disabled={file.expired} onClick={()=>onOpen(file)}>
  <FileText size={16}/><span><strong>{file.name}</strong><small>{file.expired?'Expired':file.kind==='artifact'?'Artifact':'Attachment'}</small></span>
 </button>)}</div>;
}
export default function ChatFilePreview({sessionId,file,close,api,fail}){
 const [data,setData]=useState(null),[error,setError]=useState('');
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
   <FileText size={17}/><h2>{file.name}</h2>{control}<button autoFocus className="icon-btn" aria-label="Close file preview" onClick={close}><X size={17}/></button>
  </header>}>
   {file.kind==='artifact'&&!file.expired&&<FileOpenActions target={{sessionId,fileId:file.id}} api={api} fail={fail}/>}
   <div className="chat-asset-content">
    {error?<p role="alert">{error}</p>:file.format==='pdf'?<Suspense fallback={<p>Loading PDF…</p>}><PDF file={file.name} fileUrl={url}/></Suspense>
    :file.format==='image'?<img className="chat-asset-image" src={url} alt={file.name}/>
    :file.format==='video'?<video controls src={url} aria-label={file.name}/>
    :file.format==='audio'?<audio controls src={url} aria-label={file.name}/>
    :data===null?<p>Loading preview…</p>
    :file.format==='office'?<OfficePreview doc={{...data,path:file.name}}/>
    :['html','markdown'].includes(file.format)?<TextPreview file={file.name} content={data}/>
    :<pre>{data}</pre>}
   </div>
  </FullscreenPreview>
 </div>;
}
