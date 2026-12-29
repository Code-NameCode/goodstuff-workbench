import React,{useState} from 'react';

export default function SvgPreview({url,name}){
 const [source,S]=useState(false),[text,T]=useState(''),[error,E]=useState('');
 async function toggle(){
  if(source){S(false);return;}
  S(true);if(text)return;
  try{const r=await fetch(url);if(!r.ok)throw Error('Could not load SVG source');T(await r.text());}
  catch(e){E(e.message);}
 }
 return <div className="svg-preview">
  <button className="secondary" type="button" onClick={toggle}>{source?'Image':'View SVG source'}</button>
  {source?(error?<p role="alert">{error}</p>:<pre>{text||'Loading SVG…'}</pre>):<img src={url} alt={name}/>}
 </div>;
}
