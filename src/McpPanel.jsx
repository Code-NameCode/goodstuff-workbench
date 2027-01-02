import React,{useEffect,useState} from 'react';
import './mcp-panel.css';

export default function McpPanel({api,onInsert}){
 const [status,S]=useState(null),[error,E]=useState(''),[busy,B]=useState(false);
 const [selectedPrompt,P]=useState(''),[args,A]=useState({}),[preview,V]=useState(null);
 async function refresh(){S(await api('mcp/status'));}
 useEffect(()=>{let live=true;
  api('mcp/status').then(s=>{if(live)S(s);}).catch(e=>{if(live)E(e.message);});
  const timer=setInterval(()=>api('mcp/status').then(s=>{if(live)S(s);}).catch(()=>{}),5000);
  return()=>{live=false;clearInterval(timer);};
 },[api]);
 async function action(route,body={},show){
  B(true);E('');
  try{
   const result=await api('mcp/'+route,'POST',body);
   if(result.servers)S(result);
   if(show)V({label:show,text:result.text});
  }catch(e){E(e.message);try{await refresh();}catch{}}
  finally{B(false);}
 }
 function selectPrompt(server,prompt){
  P(server+'/'+prompt.name);A({});V(null);
 }
 return <section className="mcp-panel">
  <h2>MCP Servers</h2>
  <p className="sub">Connect external tools to the built-in Pi agent. Only enabled tools are exposed. Servers can run local programs and access data you grant them.</p>
  {error&&<p role="alert">{error}</p>}
  {!status?<p role="status">Loading MCP configuration…</p>:<>
   <div className="mcp-config">
    <strong>Configuration file</strong><code>{status.configFile}</code>
    <p className="sub">Edit this file on the desktop host using the mcpServers format, then reload. Keep secrets in environment variables where possible.</p>
    <div className="mcp-actions">
     {!status.configExists&&<button className="secondary" disabled={busy} onClick={()=>action('initialize')}>Create configuration</button>}
     <button className="secondary" disabled={busy} onClick={()=>action('reload')}>Reload configuration</button>
    </div>
    {status.configError&&<p role="alert">{status.configError}</p>}
   </div>
   {!status.servers.length&&<p className="sub">No servers configured. See docs/mcp.md for examples.</p>}
   {status.servers.map(server=><article key={server.name} className="mcp-server">
    <header><div><strong>{server.name}</strong><small>{server.transport} · {server.state}</small></div>
     {server.state==='connected'||server.state==='connecting'
      ?<button className="secondary" disabled={busy} onClick={()=>action('disconnect',{server:server.name})}>Disconnect</button>
      :<button className="secondary" disabled={busy} onClick={()=>action('connect',{server:server.name})}>Connect</button>}
    </header>
    {server.error&&<p role="alert">{server.error}</p>}
    {server.state==='connected'&&<>
     <h3>Tools</h3>
     <p className="sub">Enable individual tools for Pi. Mark a tool read-only only when you trust it in plan mode.</p>
     {!server.tools.length&&<p className="sub">No tools advertised.</p>}
     {server.tools.map(tool=><div className="mcp-tool" key={tool.name}>
      <strong>{tool.name}</strong><small>{tool.description}</small>
      <label><input type="checkbox" checked={tool.enabled} disabled={busy||tool.unsupported} onChange={e=>action('tool',{server:server.name,name:tool.name,enabled:e.target.checked,readOnly:tool.readOnly})}/> Enable for Pi</label>
      <label><input type="checkbox" checked={tool.readOnly} disabled={busy||tool.unsupported||!tool.enabled} onChange={e=>action('tool',{server:server.name,name:tool.name,enabled:tool.enabled,readOnly:e.target.checked})}/> Allow in plan mode</label>
     </div>)}
     {!!server.resources.length&&<><h3>Resources</h3>{server.resources.map(r=><button className="secondary mcp-item" key={r.id} disabled={busy} onClick={()=>action('resource',{server:server.name,id:r.id},server.name+' / '+r.name)}>{r.name||r.uri}</button>)}</>}
     {!!server.prompts.length&&<><h3>Prompts</h3>{server.prompts.map(p=><div key={p.name} className="mcp-prompt">
      <button className="secondary" disabled={busy} onClick={()=>selectPrompt(server.name,p)}>{p.name}</button>
      {selectedPrompt===server.name+'/'+p.name&&<>
       {p.arguments.map(a=><label key={a.name}>{a.name}{a.required?' *':''}<input value={args[a.name]||''} maxLength={4000} onChange={e=>A(old=>({...old,[a.name]:e.target.value}))}/></label>)}
       <button className="secondary" disabled={busy||p.arguments.some(a=>a.required&&!args[a.name])} onClick={()=>action('prompt',{server:server.name,name:p.name,arguments:args},server.name+' / '+p.name)}>Preview prompt</button>
      </>}
     </div>)}</>}
    </>}
   </article>)}
   {preview&&<div className="mcp-preview"><h3>{preview.label}</h3><pre>{preview.text}</pre>
    <div className="mcp-actions"><button className="primary" onClick={()=>{onInsert('MCP context ('+preview.label+')\n'+preview.text);V(null);}}>Insert into message</button>
     <button className="secondary" onClick={()=>V(null)}>Close preview</button></div></div>}
  </>}
 </section>;
}
