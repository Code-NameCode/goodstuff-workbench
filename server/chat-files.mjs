import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {validateSvg} from './svg.mjs';

const maxFile=10_000_000;
const formats=new Map(Object.entries({
 '.txt':'text','.md':'markdown','.markdown':'markdown','.html':'html','.htm':'html',
 '.csv':'text','.json':'text','.js':'text','.ts':'text','.css':'text','.py':'text',
 '.pdf':'pdf','.docx':'office','.xlsx':'office','.png':'image','.jpg':'image',
 '.jpeg':'image','.gif':'image','.webp':'image','.svg':'image','.mp3':'audio','.wav':'audio',
 '.mp4':'video','.webm':'video'
}));
const mime={
 '.pdf':'application/pdf','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg',
 '.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav',
 '.mp4':'video/mp4','.webm':'video/webm'
};

export function createChatFiles(data){
 const root=path.join(data,'chat-files');
 const directory=session=>path.join(root,session.id);
 function generatedDirectory(session){return path.join(data,'standalone-chats',session.id,'artifacts');}
 function payload(session,file){
  return file.kind==='artifact'?path.join(generatedDirectory(session),file.name):path.join(directory(session),file.id);
 }
 function regular(file){
  try{return fs.lstatSync(file).isFile()&&fs.realpathSync(file)===path.resolve(file);}catch{return false;}
 }
 function saveUploads(session,items,at){
  if(items==null)return [];
  if(!Array.isArray(items)||items.length>12)throw Error('Attach up to 12 files');
  const prepared=items.map(item=>{
   const name=path.basename(String(item?.name||'Attachment').replaceAll('\\','/')).slice(0,240);
   const format=formats.get(path.extname(name).toLowerCase());
   if(!format)throw Error('Unsupported attachment type: '+name);
   if(typeof item.data!=='string'||item.data.length>3_400_000||!/^[A-Za-z0-9+/]*={0,2}$/.test(item.data))throw Error('Invalid attachment payload');
   let bytes=Buffer.from(item.data,'base64');
   if(path.extname(name).toLowerCase()==='.svg')bytes=validateSvg(bytes);
   return {file:{id:randomUUID(),name,format,kind:'upload',at,size:bytes.length},bytes};
  });
  if(prepared.reduce((size,item)=>size+item.bytes.length,0)>2_500_000)throw Error('Attachments must total 2.5 MB or less');
  if(prepared.length)fs.mkdirSync(directory(session),{recursive:true});
  const saved=[];
  try{
   for(const {file,bytes} of prepared){fs.writeFileSync(payload(session,file),bytes,{flag:'wx'});saved.push(file);}
   return saved;
  }catch(error){for(const file of saved)fs.unlinkSync(payload(session,file));throw error;}
 }
 function saveLibraryFiles(session,items,at){
  if(items.length>24||items.reduce((n,item)=>n+item.bytes.length,0)>24_000_000)throw Error('Saved Library attachments exceed 24 MB');
  const prepared=items.map(({name,bytes})=>{
   name=path.basename(String(name).replaceAll('\\','/')).slice(0,240);
   const format=formats.get(path.extname(name).toLowerCase());
   if(!format||bytes.length>maxFile)throw Error('Library file is unsupported or too large');
   return {file:{id:randomUUID(),name,format,kind:'upload',at,size:bytes.length},bytes};
  });
  if(prepared.length)fs.mkdirSync(directory(session),{recursive:true});
  const saved=[];
  try{for(const {file,bytes} of prepared){fs.writeFileSync(payload(session,file),bytes,{flag:'wx'});saved.push(file);}return saved;}
  catch(error){for(const file of saved)fs.unlinkSync(payload(session,file));throw error;}
 }
 function saveCapture(session,bytes,at){
  if(!Buffer.isBuffer(bytes)||bytes.length>maxFile||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('The screenshot is invalid or exceeds 10 MB.');
  const file={id:randomUUID(),name:'Page screenshot.png',format:'image',kind:'capture',at,size:bytes.length};
  fs.mkdirSync(directory(session),{recursive:true});
  fs.writeFileSync(payload(session,file),bytes,{flag:'wx'});
  return file;
 }
 function saveGeneratedImage(session,bytes,extension,at){
  if(!Buffer.isBuffer(bytes)||bytes.length>maxFile||!['.png','.jpg','.webp','.gif'].includes(extension))throw Error('Invalid generated image.');
  const file={id:randomUUID(),name:'Generated image'+extension,format:'image',kind:'generated-image',at,size:bytes.length};
  fs.mkdirSync(directory(session),{recursive:true});
  fs.writeFileSync(payload(session,file),bytes,{flag:'wx'});
  return file;
 }
 function collect(session,at){
  const dir=generatedDirectory(session);
  let names;
  try{
   if(!fs.lstatSync(dir).isDirectory()||fs.realpathSync(dir)!==path.resolve(dir))return [];
   names=fs.readdirSync(dir);
  }catch{return [];}
  const existing=new Set(session.messages.flatMap(message=>message.files||[]).filter(file=>file.kind==='artifact'&&!file.expired).map(file=>file.name));
  const files=[];
  for(const name of names){
   const format=formats.get(path.extname(name).toLowerCase()),filePath=path.join(dir,name);
   if(!format||existing.has(name)||!regular(filePath))continue;
   const {size}=fs.statSync(filePath);
   if(size>maxFile)continue;
   files.push({id:randomUUID(),name,format,kind:'artifact',at,size});
   if(files.length===24)break;
  }
  return files;
 }
 function expire(session,cutoff){
  let changed=false;
  for(const message of session.messages){
   if(message.attachments&&Date.parse(message.at)<=cutoff){
    message.expiredAttachments=message.attachments.map(item=>item.name);
    delete message.attachments;
    changed=true;
   }
   for(const file of message.files||[]){
    if(file.kind==='generated-image'||file.expired||Date.parse(file.at)>cutoff)continue;
    const target=payload(session,file);
    if(regular(target))fs.unlinkSync(target);
    file.expired=true;
    changed=true;
   }
  }
  return changed;
 }
 function remove(session){
  for(const message of session.messages)for(const file of message.files||[]){
   const target=payload(session,file);
   if(!file.expired&&regular(target))fs.unlinkSync(target);
  }
 }
 function open(session,id){
  const file=session.messages.flatMap(message=>message.files||[]).find(item=>item.id===id);
  if(!file||file.expired)throw Error('This file is unavailable or expired');
  const target=payload(session,file);
  if(!regular(target)||fs.statSync(target).size>maxFile)throw Error('This file is unavailable or too large');
  return {file,target,mime:mime[path.extname(file.name).toLowerCase()]||'text/plain; charset=utf-8'};
 }
 return {saveLibraryFiles,saveUploads,saveCapture,saveGeneratedImage,collect,expire,remove,open,generatedDirectory,payload};
}
