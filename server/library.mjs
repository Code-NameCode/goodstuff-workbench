import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {validateSvg} from './svg.mjs';

export const libraryKinds=['reports','templates','prompts','council','designs','extras'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxFile=8*1024*1024;
const extensions={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.txt':'text/plain','.md':'text/markdown','.markdown':'text/markdown'};
function text(value,limit){const s=String(value??'');if(s.length>limit)throw Error('Library content is too large');return s;}
function fileType(name,bytes){
 const mime=extensions[path.extname(name).toLowerCase()];if(!mime)throw Error('Choose a photo, TXT or Markdown file');
 if(mime==='image/png'&&!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||
    mime==='image/jpeg'&&!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||
    mime==='image/gif'&&!/^GIF8[79]a/.test(bytes.subarray(0,6).toString())||
    mime==='image/webp'&&!(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'))throw Error('Photo format does not match its file extension');
 return mime;
}
export function createLibrary({data}){
 const dir=path.join(data,'library');fs.mkdirSync(dir,{recursive:true});
 function location(id,ext='.json'){if(!uuid.test(id))throw Error('Library item not found');return path.join(dir,id+ext);}
 function get(id){const file=location(id);if(!fs.existsSync(file))throw Error('Library item not found');return JSON.parse(fs.readFileSync(file,'utf8'));}
 function persist(item){const file=location(item.id),tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(item),{mode:0o600});fs.renameSync(tmp,file);}
 function list(kind){
  if(kind&&!libraryKinds.includes(kind))throw Error('Unknown library section');
  return fs.readdirSync(dir).filter(n=>n.endsWith('.json')&&uuid.test(n.slice(0,-5))).map(n=>get(n.slice(0,-5)))
   .filter(i=>!kind||i.kind===kind).sort((a,b)=>b.updated.localeCompare(a.updated))
   .map(({id,kind,title,description,tags,created,updated,source,file})=>({id,kind,title,description,tags,created,updated,source,file}));
 }
 function save(input,existingId){
  const old=existingId?get(existingId):null,kind=old?.kind||input.kind;
  if(!libraryKinds.includes(kind))throw Error('Unknown library section');
  const title=text(input.title??old?.title,200).trim();if(!title)throw Error('Enter a title');
  const stamp=new Date().toISOString();
  const item={id:old?.id||randomUUID(),kind,title,description:text(input.description??old?.description,1000),
   tags:[...new Set((Array.isArray(input.tags)?input.tags:old?.tags||[]).map(t=>text(t,40).trim()).filter(Boolean))].slice(0,20),
   created:old?.created||stamp,updated:stamp,source:old?.source||input.source||null,file:old?.file||null};
  if(kind==='templates'){
   item.content=Object.fromEntries(['html','css','js'].map(k=>[k,text(input.content?.[k]??old?.content?.[k],500000)]));
   if(!Object.values(item.content).some(v=>v.trim()))throw Error('Add HTML, CSS or JavaScript');
  }else item.content=text(input.content??old?.content,1000000);
  let bytes;
  if(input.file){
   if(kind!=='extras')throw Error('Files belong in Extras');
   const name=path.basename(text(input.file.name,200).replaceAll('\\','/'));
   const encoded=String(input.file.data||'');
   if(!encoded||encoded.length>Math.ceil(maxFile/3)*4||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))throw Error('Invalid or oversized file');
   bytes=Buffer.from(encoded,'base64');if(!bytes.length||bytes.length>maxFile)throw Error('File must be 8 MB or smaller');
   const mime=fileType(name,bytes);
   if(mime==='image/svg+xml')bytes=validateSvg(bytes);
   item.file={name,mime,size:bytes.length};
  }
  if(kind!=='templates'&&kind!=='extras'&&!item.content.trim())throw Error('Enter content');
  if(kind==='extras'&&!item.file&&!item.content.trim())throw Error('Add a file or text');
  if(bytes){const f=location(item.id,'.bin'),tmp=f+'.tmp';fs.writeFileSync(tmp,bytes,{mode:0o600});fs.renameSync(tmp,f);}
  persist(item);return item;
 }
 function remove(id){get(id);fs.unlinkSync(location(id));const bin=location(id,'.bin');if(fs.existsSync(bin))fs.unlinkSync(bin);return {ok:true};}
 function file(id){const item=get(id);if(!item.file)throw Error('File not found');return {metadata:item.file,bytes:fs.readFileSync(location(id,'.bin'))};}
 return {list,get,save,remove,file};
}
