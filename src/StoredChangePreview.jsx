import React,{useEffect,useState} from 'react';
import ChangePreview from './ChangePreview.jsx';

export default function StoredChangePreview({reference}){
 const [result,setResult]=useState(null);
 useEffect(()=>{
  const controller=new AbortController();
  if(reference.text!==undefined)return ()=>controller.abort();
  fetch('/api/references?'+new URLSearchParams({project:reference.projectId,id:reference.id}),{signal:controller.signal})
   .then(r=>{if(!r.ok)throw Error('Could not load change');return r.json()})
   .then(value=>setResult({id:reference.id,text:value.text}))
   .catch(error=>{if(!controller.signal.aborted)setResult({id:reference.id,error:error.message})});
  return ()=>controller.abort();
 },[reference.id,reference.projectId,reference.text]);
 const data=reference.text!==undefined?{text:reference.text}:result?.id===reference.id?result:null;
 return data?.error?<p role="alert">{data.error}</p>:data?<ChangePreview text={data.text}/>:<p className="sub">Loading change…</p>;
}
