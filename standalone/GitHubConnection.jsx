import React,{useState} from 'react';
import {githubConnector} from '../server/github-connector.mjs';

export default function GitHubConnection({token,onSave,onRemove,disabled}){
 const [input,setInput]=useState(''),[query,setQuery]=useState(''),[items,setItems]=useState([]),[next,setNext]=useState(null),[detail,setDetail]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function run(work){setBusy(true);setError('');try{await work();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function browse(cursor=''){const result=await githubConnector(token).browse(query,cursor);setItems(old=>cursor?[...old,...result.items]:result.items);setNext(result.next);setDetail(null);}
 return <section className="vault" aria-label="GitHub connector">
  <h2>GitHub</h2>
  {error&&<p role="alert" className="error">{error}</p>}
  {!token?<form onSubmit={e=>{e.preventDefault();void run(async()=>{await githubConnector(input.trim()).account();await onSave(input.trim());setInput('');});}}>
   <p>Connect a fine-grained personal access token with repository contents, issues and pull requests read permissions.</p>
   <label>GitHub personal access token<input type="password" autoComplete="new-password" required value={input} onChange={e=>setInput(e.target.value)}/></label>
   <button className="button primary" disabled={disabled||busy}>Connect GitHub</button>
  </form>:<>
   <p>GitHub connected. The agent can search and read repositories.</p>
   <form onSubmit={e=>{e.preventDefault();void run(()=>browse());}}>
    <label>Repository search<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search repositories"/></label>
    <button className="button secondary" disabled={busy}>Search GitHub</button>
   </form>
   {items.map(item=><button type="button" className="button secondary" key={item.id} disabled={busy} onClick={()=>void run(async()=>setDetail(await githubConnector(token).read(item.id)))}>{item.title}</button>)}
   {next&&<button className="button secondary" disabled={busy} onClick={()=>void run(()=>browse(next))}>Load more</button>}
   {detail&&<pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{detail.text}</pre>}
   <button className="button secondary" disabled={busy||disabled} onClick={()=>void run(async()=>{await onRemove();setItems([]);setDetail(null);setNext(null);})}>Disconnect GitHub</button>
  </>}
 </section>;
}
