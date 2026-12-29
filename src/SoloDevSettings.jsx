import React,{useEffect,useState} from 'react';

export default function SoloDevSettings({api,mutate,revision}){
 const [company,setCompany]=useState(null),[base,setBase]=useState(revision),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [preview,setPreview]=useState('');
 function chooseLogo(event){
  const file=event.target.files?.[0];if(!file)return;
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>1000000){setError('Choose a PNG or JPEG under 1 MB.');return;}
  const reader=new FileReader();
  reader.onload=()=>{const value=String(reader.result);setPreview(value);setCompany(old=>({...old,logoData:value.split(',')[1],removeLogo:false}));setError('');};
  reader.onerror=()=>setError('Could not read the logo.');reader.readAsDataURL(file);
 }
 function load(){api('solo-dev').then(data=>{setCompany(data.company);setBase(data.revision);setError('');}).catch(e=>setError(e.message));}
 useEffect(load,[]);
 async function save(event){
  event.preventDefault();setBusy(true);setError('');
  try{const result=await mutate('company',company,base);setBase(result.revision);setCompany(result.company);setPreview('');}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <section className="solo-dev"><h2>Solo Dev Management</h2>
  {error&&<p role="alert">{error} <button type="button" onClick={load}>Reload saved details</button></p>}
  {company&&<form onSubmit={save}>
   <label>Company logo<input type="file" accept="image/png,image/jpeg" onChange={chooseLogo}/></label>
   {(preview||company.logoId&&!company.removeLogo)&&<img className="solo-logo-preview" alt="Company logo preview" src={preview||'/api/solo-dev/logo?id='+company.logoId}/>}
   {(preview||company.logoId&&!company.removeLogo)&&<button type="button" onClick={()=>{setPreview('');setCompany(old=>({...old,logoData:undefined,removeLogo:true}));}}>Remove logo</button>}
   {[['name','Company name','text'],['email','Email address','email'],['location','Location','text'],['website','Website address','url']].map(([key,label,type])=><label key={key}>{label}<input type={type} value={company[key]} onChange={e=>setCompany({...company,[key]:e.target.value})} placeholder={key==='website'?'https://example.com':undefined}/></label>)}
   <button className="primary" disabled={busy}>Save company details</button>
  </form>}
 </section>;
}
