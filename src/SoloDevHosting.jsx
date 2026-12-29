import React,{useState} from 'react';

const fields={
 sites:[['name','Site or app name'],['provider','Hosting provider'],['account','Server or account label'],['publicUrl','Public URL','url'],['stagingUrl','Staging URL','url'],['dashboardUrl','Hosting dashboard URL','url'],['notes','Notes']],
 domains:[['domain','Domain name'],['registrar','Registrar'],['registrarUrl','Registrar dashboard URL','url'],['dnsProvider','DNS provider'],['dnsUrl','DNS dashboard URL','url'],['nameservers','Nameservers'],['renewalDate','Renewal date','date'],['notes','Notes']]
};

export default function SoloDevHosting({data,mutate,onChange,openLink}){
 const [section,setSection]=useState('sites'),[editor,setEditor]=useState(null),[revision,setRevision]=useState(0);
 const [client,setClient]=useState(''),[query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const sites=section==='sites',records=data[section]||[];
 function edit(record){
  setEditor(record?structuredClone(record):{clientId:client,type:'website',links:[],archived:false});
  setRevision(data.revision);setError('');
 }
 function field(key,value){setEditor(old=>({...old,[key]:value}));}
 async function save(value,base){
  setBusy(true);setError('');
  try{const next=await mutate(section,value,base);onChange(next);setEditor(null);}
  catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 function select(key,label,options,required=false){
  return <label>{label}<select aria-label={label} required={required} value={editor[key]||''} onChange={e=>field(key,e.target.value)}><option value="">Select</option>{options.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;
 }
 function changeSection(next){setSection(next);setEditor(null);setError('');setQuery('');}
 const visible=records.filter(r=>(!client||r.clientId===client)&&JSON.stringify(r).toLowerCase().includes(query.toLowerCase()));
 return <section className="solo-hosting">
  <h2>Hosting directory</h2>
  <div className="solo-actions">{[['sites','Websites and apps'],['domains','Domains']].map(([key,label])=><button key={key} aria-current={section===key?'page':undefined} onClick={()=>changeSection(key)}>{label}</button>)}</div>
  <div className="solo-form"><label>Filter by client<select value={client} onChange={e=>setClient(e.target.value)}><option value="">All clients</option>{data.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>Search hosting<input value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
  {error&&<p role="alert">{error}</p>}
  <button className="primary" onClick={()=>edit(null)}>Add {sites?'website or app':'domain'}</button>
  {editor&&<form className="solo-form" onSubmit={e=>{e.preventDefault();void save(editor,revision);}}>
   {select('clientId','Client',data.clients.filter(c=>!c.archived||c.id===editor.clientId).map(c=>[c.id,c.name]),true)}
   {sites&&<>{select('type','Type',[['website','Website'],['app','App']],true)}{select('repoId','Repository',data.repos.filter(r=>!r.clientId||r.clientId===editor.clientId).map(r=>[r.id,r.name]))}</>}
   {fields[section].map(([key,label,type])=><label key={key}>{label}<input type={type||'text'} required={key==='name'||key==='domain'} value={editor[key]||''} onChange={e=>field(key,e.target.value)}/></label>)}
   {!sites&&select('siteId','Linked website or app',(data.sites||[]).filter(s=>s.clientId===editor.clientId).map(s=>[s.id,s.name]))}
   {sites&&<><h3>Additional dashboard links</h3>{(editor.links||[]).map((link,index)=><div className="solo-line" key={index}>
    {['label','url'].map(key=><label key={key}>{key}<input required type={key==='url'?'url':'text'} value={link[key]} onChange={e=>field('links',editor.links.map((l,i)=>i===index?{...l,[key]:e.target.value}:l))}/></label>)}
    <button type="button" onClick={()=>field('links',editor.links.filter((_,i)=>i!==index))}>Remove</button></div>)}
    <button type="button" onClick={()=>field('links',[...(editor.links||[]),{label:'',url:''}])}>Add dashboard link</button></>}
   <div className="solo-actions"><button className="primary" disabled={busy}>Save record</button><button type="button" onClick={()=>setEditor(null)}>Cancel</button>
    {revision!==data.revision&&<button type="button" onClick={()=>setRevision(data.revision)}>Use latest revision</button>}</div>
  </form>}
  {!visible.length&&<p className="sub">No matching records.</p>}
  <div className="rows">{visible.map(record=><article className="project-card solo-record" key={record.id}>
   <div><b>{record.name||record.domain}</b><p>{data.clients.find(c=>c.id===record.clientId)?.name} · {record.archived?'Archived':sites?record.type:record.registrar||'Domain'}</p>
    {sites&&<><p>{[record.provider,record.account].filter(Boolean).join(' · ')}</p><p>{(data.domains||[]).filter(d=>d.siteId===record.id&&!d.archived).map(d=>d.domain).join(', ')}</p></>}
    {!sites&&<><p>{record.dnsProvider} {record.renewalDate&&' · Renews '+record.renewalDate}</p><p>{(data.sites||[]).find(s=>s.id===record.siteId)?.name}</p></>}
    {record.notes&&<p>{record.notes}</p>}
   </div>
   <div className="solo-actions">{(sites?[['Live site',record.publicUrl],['Staging',record.stagingUrl],['Hosting dashboard',record.dashboardUrl],['Repository',data.repos.find(r=>r.id===record.repoId)?.repository],...(record.links||[]).map(l=>[l.label,l.url])]:[['Registrar',record.registrarUrl],['DNS dashboard',record.dnsUrl]]).filter(([,url])=>url).map(([label,url],i)=><button key={i} onClick={()=>openLink(url)}>{label}</button>)}
    <button onClick={()=>edit(record)}>Edit</button><button disabled={busy} onClick={()=>save({...record,archived:!record.archived},data.revision)}>{record.archived?'Restore':'Archive'}</button></div>
  </article>)}</div>
 </section>;
}
