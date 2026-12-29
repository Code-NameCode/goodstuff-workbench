import React,{useEffect,useState} from 'react';
import './solo-dev.css';
import SoloDevHosting from './SoloDevHosting.jsx';

const today=()=>new Date().toISOString().slice(0,10);
const decimals=currency=>{try{return new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits;}catch{return 2;}};
const money=(amount,currency)=>{try{return new Intl.NumberFormat('en',{style:'currency',currency}).format(amount/10**decimals(currency));}catch{return String(amount);}};
const blankLine=()=>({description:'',quantity:1,price:''});
async function exportInvoice(invoice){
 const response=await fetch('/api/solo-dev/invoice.pdf?id='+encodeURIComponent(invoice.id));
 if(!response.ok)throw Error((await response.json()).error||'PDF export failed');
 const blob=await response.blob(),name=(invoice.number||'DRAFT')+'.pdf';
 if(window.workbenchDesktop?.saveInvoice){
  await window.workbenchDesktop.saveInvoice(name,new Uint8Array(await blob.arrayBuffer()));return;
 }
 if(window.GoodstuffDevice?.saveInvoice){
  const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
  window.GoodstuffDevice.saveInvoice(name,encoded);return;
 }
 const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function blank(section){
 if(section==='clients')return {name:'',contact:'',email:'',address:'',archived:false};
 if(section==='repos')return {name:'',projectId:'',clientId:'',repository:'',deployment:''};
 return {clientId:'',currency:'USD',issueDate:today(),dueDate:today(),lines:[blankLine()]};
}
export default function SoloDevWorkspace({api,mutate,revision,projects}){
 const [section,setSection]=useState('clients'),[data,setData]=useState(null),[editor,setEditor]=useState(null),[base,setBase]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 function load(){api('solo-dev').then(setData).catch(e=>setError(e.message));}
 useEffect(()=>{load();},[revision]);
 function edit(item){
  const value=item?structuredClone(item):blank(section);
  if(section==='invoices'&&item)value.lines=item.lines.map(l=>({...l,price:String(l.unit/10**decimals(item.currency))}));
  setEditor(value);setBase(data.revision);setError('');
 }
 function field(key,value){setEditor(old=>({...old,[key]:value}));}
 async function send(action,value,version){
  setBusy(true);setError('');
  try{const next=await mutate(action,value,version);setData(next);setEditor(null);}
  catch(e){setError(e.message);load();}finally{setBusy(false);}
 }
 function submit(event,issue=false){
  event.preventDefault();
  const value={...editor};
  if(section==='invoices'){
   const scale=10**decimals(value.currency);
   value.lines=value.lines.map(l=>({description:l.description,quantity:Number(l.quantity),unit:Math.round(Number(l.price)*scale)}));
  }
  void send(section,{...value,...(issue?{action:'issue'}:{})},base);
 }
 function lineField(index,key,value){field('lines',editor.lines.map((l,i)=>i===index?{...l,[key]:value}:l));}
 function input(key,label,type='text',required=false){
  return <label key={key}>{label}<input type={type} required={required} value={editor[key]??''} onChange={e=>field(key,e.target.value)}/></label>;
 }
 function select(key,label,options,required=false){
  return <label>{label}<select aria-label={label} required={required} value={editor[key]||''} onChange={e=>field(key,e.target.value)}><option value="">Select</option>{options.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;
 }
 function openLink(url){
  if(window.workbenchDesktop?.openExternal)window.workbenchDesktop.openExternal(url);
  else if(window.GoodstuffDevice?.openExternal)window.GoodstuffDevice.openExternal(url);
  else window.open(url,'_blank','noopener,noreferrer');
 }
 const labels={clients:'Clients',repos:'Live Repos',hosting:'Hosting',invoices:'Invoices'};
 return <div className="page-pad solo-dev"><h1>Solo Dev</h1>
  <nav className="solo-tabs" aria-label="Solo Dev sections">{Object.entries(labels).map(([key,label])=><button key={key} aria-current={section===key?'page':undefined} onClick={()=>{setSection(key);setEditor(null);setError('');}}>{label}</button>)}</nav>
  {error&&<p role="alert">{error}</p>}
  {data&&section==='hosting'&&<SoloDevHosting data={data} mutate={mutate} onChange={setData} openLink={openLink}/>}
  {section!=='hosting'&&(!data?<p>Loading Solo Dev…</p>:<>
   <div className="page-heading"><h2>{labels[section]}</h2><button className="primary" onClick={()=>edit(null)}>Add {section==='repos'?'repository':section==='clients'?'client':'invoice'}</button></div>
   {editor&&<form className="solo-form" onSubmit={event=>submit(event)}>
    {section==='clients'&&<>{input('name','Client or business name','text',true)}{input('contact','Contact name')}{input('email','Billing email','email')}{input('address','Billing address')}</>}
    {section==='repos'&&<>{input('name','Repository name','text',true)}
     <label>Workbench project<select value={editor.projectId} onChange={e=>{
      const project=projects.find(p=>p.id===e.target.value),repo=project?.githubPublishRepo||project?.githubRepositories?.[0];
      setEditor({...editor,projectId:e.target.value,name:editor.name||project?.name||'',repository:repo?'https://github.com/'+repo:editor.repository});
     }}><option value="">Select</option>{projects.filter(p=>!p.archivedAt).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
     {input('repository','Repository URL','url')}{input('deployment','Deployment URL','url')}
     {select('clientId','Client',data.clients.filter(c=>!c.archived).map(c=>[c.id,c.name]))}</>}
    {section==='invoices'&&<>{select('clientId','Client',data.clients.filter(c=>!c.archived).map(c=>[c.id,c.name]),true)}
     {input('currency','Currency code','text',true)}{input('issueDate','Issue date','date',true)}{input('dueDate','Due date','date',true)}
     {editor.lines.map((line,index)=><div className="solo-line" key={index}>
      {['description','quantity','price'].map(key=><label key={key}>{key}<input required type={key==='description'?'text':'number'} min={key==='quantity'?'0.001':'0'} step={key==='quantity'?'0.001':'any'} value={line[key]} onChange={e=>lineField(index,key,e.target.value)}/></label>)}
      <button type="button" disabled={editor.lines.length===1} onClick={()=>field('lines',editor.lines.filter((_,i)=>i!==index))}>Remove</button>
     </div>)}
     <button type="button" onClick={()=>field('lines',[...editor.lines,blankLine()])}>Add line</button></>}
    <div className="solo-actions"><button className="primary" disabled={busy}>Save {section==='invoices'?'draft':'record'}</button>
     {section==='invoices'&&<button type="button" disabled={busy} onClick={event=>{if(event.currentTarget.form.reportValidity())submit(event,true);}}>Issue invoice</button>}
     <button type="button" onClick={()=>setEditor(null)}>Cancel</button></div>
   </form>}
   {!data[section].length&&<p className="sub">No {labels[section].toLowerCase()} yet.</p>}
   <div className="rows">{data[section].map(item=><article className="project-card solo-record" key={item.id}>
    <div><b>{item.name||item.number||'Invoice draft'}</b>
     {section==='clients'&&<p>{item.email} {item.archived?' · Archived':''}</p>}
     {section==='repos'&&<p>{item.projectId?projects.find(p=>p.id===item.projectId)?.name||'Project unavailable':''}</p>}
     {section==='invoices'&&<p>{item.client?.name||data.clients.find(c=>c.id===item.clientId)?.name} · {item.status} · {money(item.total,item.currency)}</p>}
    </div>
    <div className="solo-actions">
     {section==='repos'&&[ ['Repository',item.repository],['Deployment',item.deployment] ].filter(([,url])=>url).map(([label,url])=><button key={label} onClick={()=>openLink(url)}>{label}</button>)}
     {(section!=='invoices'||item.status==='draft')&&<button onClick={()=>edit(item)}>Edit</button>}
     {section==='clients'&&<button disabled={busy} onClick={()=>send('clients',{...item,archived:!item.archived},data.revision)}>{item.archived?'Restore':'Archive'}</button>}
     {section==='repos'&&<button disabled={busy} onClick={()=>send('repos',{id:item.id,action:'delete'},data.revision)}>Remove</button>}
     {section==='invoices'&&<button onClick={async()=>{
      setError('');
      try{await exportInvoice(item);}catch(e){setError(e.message);}
     }}>Export PDF</button>}
     {section==='invoices'&&item.status==='issued'&&<button disabled={busy} onClick={()=>send('invoices',{id:item.id,action:'paid'},data.revision)}>Mark paid</button>}
     {section==='invoices'&&item.status==='issued'&&<button disabled={busy} onClick={()=>{if(confirm('Void this invoice?'))void send('invoices',{id:item.id,action:'void'},data.revision);}}>Void</button>}
    </div>
   </article>)}</div>
  </>)}
 </div>;
}
