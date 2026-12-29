import React,{useEffect,useMemo,useState} from 'react';

function originsIn(content){
 const found=new Set();
 for(const match of String(content).matchAll(/https:\/\/[^\s"'<>\x60)]+/gi)){
  try{found.add(new URL(match[0]).origin);}catch{}
 }
 return [...found].slice(0,8);
}
async function post(route,data){
 const response=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Preview unavailable');return result;
}
export default function ArtifactRuntime({file,content,projectId}){
 const [approved,A]=useState([]),[url,U]=useState(''),[error,E]=useState(''),[originInput,O]=useState('');
 const origins=useMemo(()=>originsIn(content),[content]);
 useEffect(()=>{
  if(!projectId)return;
  let live=true,token;
  U('');E('');
  const timer=setTimeout(()=>{post('artifact-preview',{projectId,file,content,origins:approved}).then(grant=>{
   token=grant.token;
   if(live)U(grant.url);else void post('artifact-preview/close',{token}).catch(()=>{});
  }).catch(e=>{if(live)E(e.message);});},150);
  return()=>{live=false;clearTimeout(timer);if(token)void post('artifact-preview/close',{token}).catch(()=>{});};
 },[projectId,file,content,approved]);
 const inlinePolicy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'";
 return <div className="artifact-runtime">
  {projectId&&<details><summary>External resources</summary>
   {[...new Set([...origins,...approved])].map(origin=><label key={origin} style={{display:'block'}}><input type="checkbox" checked={approved.includes(origin)}
    onChange={e=>{const checked=e.target.checked;A(old=>checked?[...old,origin]:old.filter(x=>x!==origin));}}/> Allow {origin} for this preview</label>)}
   <form onSubmit={e=>{e.preventDefault();try{const u=new URL(originInput);if(u.protocol!=='https:'||u.username||u.password)throw Error();A(old=>[...new Set([...old,u.origin])].slice(0,8));O('');E('');}catch{E('Enter an HTTPS origin.');}}}>
    <input aria-label="External HTTPS origin" placeholder="https://cdn.example.com" value={originInput} onChange={e=>O(e.target.value)}/><button type="submit">Allow origin</button>
   </form>
  </details>}
  {error?<p role="alert">{error}</p>:projectId?(url?<iframe className="rendered-file" key={url} title={file+' preview'} sandbox="allow-scripts" src={url}/>:<p>Loading artifact…</p>):
   <iframe className="rendered-file" title={file+' preview'} sandbox="allow-scripts" srcDoc={'<meta http-equiv="Content-Security-Policy" content="'+inlinePolicy+'">'+content}/>}
 </div>;
}
