import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import sharp from 'sharp';

const initial=()=>({version:1,revision:0,enabled:false,company:{name:'',email:'',location:'',website:''},clients:[],repos:[],sites:[],domains:[],invoices:[],nextNumber:1});
function string(value,max=300){const result=String(value??'').trim();if(result.length>max)throw Error('Text exceeds the allowed length');return result;}
function required(value,max){const result=string(value,max);if(!result)throw Error('Required field is missing');return result;}
function email(value){const result=string(value,254);if(result&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result))throw Error('Enter a valid email address');return result;}
function url(value){const result=string(value,2048);if(!result)return '';let parsed;try{parsed=new URL(result);}catch{throw Error('Enter a valid URL');}if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)throw Error('Enter an HTTP or HTTPS URL without credentials');return parsed.href;}
function date(value){const result=string(value,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(result)||!Number.isFinite(Date.parse(result))||new Date(result).toISOString().slice(0,10)!==result)throw Error('Enter a valid date');return result;}
function conflict(){const error=Error('This record changed. Refresh and retry your edit.');error.status=409;throw error;}
export function createSoloDev(data){
 const file=path.join(data,'solo-dev.json');
 const assets=path.join(data,'solo-dev-assets');
 function logoBytes(id){
  if(!/^[a-f0-9]{64}$/.test(id||''))return null;
  return fs.readFileSync(path.join(assets,id+'.jpg'));
 }
 async function storeLogo(encoded){
  if(typeof encoded!=='string'||encoded.length>1400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('Choose a PNG or JPEG logo under 1 MB');
  const bytes=Buffer.from(encoded,'base64');
  if(bytes.length>1000000)throw Error('Logo must be under 1 MB');
  const image=sharp(bytes,{limitInputPixels:16000000});
  const info=await image.metadata();
  if(!['png','jpeg'].includes(info.format)||!info.width||!info.height)throw Error('Choose a PNG or JPEG logo');
  const normalized=await image.rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).toColourspace('srgb').jpeg({quality:90}).toBuffer();
  const id=createHash('sha256').update(normalized).digest('hex');
  fs.mkdirSync(assets,{recursive:true});
  const destination=path.join(assets,id+'.jpg');
  if(!fs.existsSync(destination)){
   const temp=destination+'.'+randomUUID()+'.tmp';
   try{fs.writeFileSync(temp,normalized,{mode:0o600});fs.renameSync(temp,destination);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
  }
  return id;
 }
 function read(){
  if(!fs.existsSync(file))return initial();
  const state=JSON.parse(fs.readFileSync(file,'utf8'));
  if(state.version!==1||!Array.isArray(state.clients)||!Array.isArray(state.repos)||!Array.isArray(state.invoices))throw Error('Solo Dev data cannot be read');
  state.sites??=[];state.domains??=[];
  return state;
 }
 function write(state){fs.mkdirSync(data,{recursive:true});const temp=file+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(temp,JSON.stringify(state),{mode:0o600});fs.renameSync(temp,file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}}
 function mutate(action,input){
  const state=read();
  if(input.revision!==state.revision)conflict();
  if(action==='toggle'){state.enabled=!!input.enabled;}
  else{
   if(!state.enabled)throw Error('Enable Solo Dev Channel first');
   if(action==='company')state.company={name:string(input.name,150),email:email(input.email),location:string(input.location,500),website:url(input.website),logoId:input.removeLogo?'':input.logoId&&/^[a-f0-9]{64}$/.test(input.logoId)&&fs.existsSync(path.join(assets,input.logoId+'.jpg'))?input.logoId:state.company.logoId||''};
   else if(['clients','repos','sites','domains','invoices'].includes(action)){
    const list=state[action], existing=input.id?list.find(item=>item.id===input.id):null;
    if(input.id&&!existing)throw Error('Record not found');
    if(input.operation==='delete'){if(action!=='repos')throw Error('Cannot delete this record');state.repos=list.filter(item=>item.id!==input.id);}
    else{
     let item;
     if(action==='sites'||action==='domains'){
      const clientId=string(input.clientId,100);
      if(!state.clients.some(c=>c.id===clientId&&(!c.archived||existing?.clientId===c.id)))throw Error('Select a client');
      if(action==='sites'){
       const repoId=string(input.repoId,100);
       if(repoId&&!state.repos.some(r=>r.id===repoId&&(!r.clientId||r.clientId===clientId)))throw Error('Repository belongs to another client or is unavailable');
       if(existing&&existing.clientId!==clientId&&state.domains.some(d=>d.siteId===existing.id))throw Error('Unlink domains before changing the client');
       if(!['website','app'].includes(input.type))throw Error('Select a site type');
       if(!Array.isArray(input.links||[])||(input.links||[]).length>20)throw Error('Too many dashboard links');
       item={clientId,name:required(input.name,150),type:input.type,provider:string(input.provider,100),account:string(input.account,150),publicUrl:url(input.publicUrl),stagingUrl:url(input.stagingUrl),dashboardUrl:url(input.dashboardUrl),repoId,notes:string(input.notes,3000),links:(input.links||[]).map(l=>({label:required(l.label,100),url:url(required(l.url,2048))})),archived:!!input.archived};
      }else{
       const domain=required(input.domain,253).toLowerCase().replace(/\.$/,'');
       if(!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain))throw Error('Enter a valid domain name');
       if(state.domains.some(d=>d.domain===domain&&d.id!==existing?.id))throw Error('This domain is already recorded');
       const siteId=string(input.siteId,100);
       if(siteId&&!state.sites.some(s=>s.id===siteId&&s.clientId===clientId))throw Error('Select a site belonging to this client');
       item={clientId,domain,siteId,registrar:string(input.registrar,150),registrarUrl:url(input.registrarUrl),dnsProvider:string(input.dnsProvider,150),dnsUrl:url(input.dnsUrl),nameservers:string(input.nameservers,1000),renewalDate:input.renewalDate?date(input.renewalDate):'',notes:string(input.notes,3000),archived:!!input.archived};
      }
     }
     if(action==='clients')item={name:required(input.name,150),contact:string(input.contact,150),email:email(input.email),address:string(input.address,1000),archived:!!input.archived};
     if(action==='repos'){
      const repository=url(input.repository),deployment=url(input.deployment);
      if(!repository&&!deployment&&!input.projectId)throw Error('Add a repository or deployment URL');
      if(input.clientId&&!state.clients.some(c=>c.id===input.clientId))throw Error('Client not found');
      item={name:required(input.name,150),repository,deployment,projectId:string(input.projectId,100),clientId:string(input.clientId,100)};
     }
     if(action==='invoices'){
      if(existing&&input.operation==='paid'){
       if(existing.status!=='issued')throw Error('Only issued invoices can be marked paid');
       existing.status='paid';existing.paidAt=new Date().toISOString();state.revision++;write(state);return state;
      }
      if(existing&&input.operation==='void'){
       if(existing.status!=='issued')throw Error('Only issued invoices can be voided');
       existing.status='void';state.revision++;write(state);return state;
      }
      if(existing&&existing.status!=='draft')throw Error('Issued invoices are immutable');
      const client=state.clients.find(c=>c.id===input.clientId);
      if(!client||client.archived)throw Error('Select an active client');
      const currency=string(input.currency,3).toUpperCase();if(!/^[A-Z]{3}$/.test(currency))throw Error('Enter a three-letter currency');
      if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>100)throw Error('Add invoice line items');
      const lines=input.lines.map(line=>{
       const quantity=Number(line.quantity),unit=Number(line.unit);
       if(!Number.isFinite(quantity)||quantity<=0||quantity>1000000||Math.abs(Math.round(quantity*1000)-quantity*1000)>0.000001||!Number.isSafeInteger(unit)||unit<0||unit>100000000)throw Error('Invalid quantity or unit price');
       return {description:required(line.description,300),quantity,unit,total:Math.round(quantity*unit)};
      });
      const total=lines.reduce((sum,line)=>sum+line.total,0);
      if(!Number.isSafeInteger(total))throw Error('Invoice total is too large');
      item={clientId:client.id,currency,issueDate:date(input.issueDate),dueDate:date(input.dueDate),lines,total,status:'draft',number:existing?.number||null};
      if(item.dueDate<item.issueDate)throw Error('Due date must follow issue date');
      if(input.operation==='issue'){
       if(!state.company.name||!state.company.email||!client.email)throw Error('Add company name, company email and client billing email before issuing');
       item.status='issued';item.number='INV-'+String(state.nextNumber++).padStart(5,'0');
       item.seller={...state.company};item.client={...client};
      }
     }
     if(existing)Object.assign(existing,item);
     else list.push({...item,id:randomUUID()});
    }
   }else throw Error('Unknown Solo Dev action');
  }
  state.revision++;write(state);return state;
 }
 return {read,mutate,storeLogo,logoBytes};
}
