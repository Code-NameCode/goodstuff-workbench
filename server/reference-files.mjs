import fs from 'node:fs';
import path from 'node:path';
import {StringDecoder} from 'node:string_decoder';

export const defaultReferenceFileMB=5;
export const maxReferenceFileMB=20;
export const referenceExcerptBytes=7500;
export const validReferenceFileMB=value=>Number.isInteger(value)&&value>=1&&value<=maxReferenceFileMB;
export const referenceFileLimit=settings=>validReferenceFileMB(settings?.referenceFileMB)?settings.referenceFileMB:defaultReferenceFileMB;
export const privateReferencePath=relative=>String(relative).split(/[\\/]/).some(part=>part!=='.'&&(part.startsWith('.')||/\.(pem|key|p12|pfx)$/i.test(part)));

export function projectReferenceFile(root,relative,limitMB){
 let base,file;
 try{
  base=fs.realpathSync(root);
  if(typeof relative!=='string'||path.isAbsolute(relative)||privateReferencePath(relative))throw Error();
  file=fs.realpathSync(path.resolve(base,relative));
 }catch{throw Error('Invalid project reference: '+relative);}
 const canonical=path.relative(base,file);
 if(!canonical||path.isAbsolute(canonical)||privateReferencePath(canonical))throw Error('Invalid project reference: '+relative);
 const stat=fs.statSync(file);
 if(!stat.isFile())throw Error('Invalid project reference: '+relative);
 if(stat.size>limitMB*1_000_000)throw Error('Referenced file exceeds '+limitMB+' MB: '+relative);
 return {file,size:stat.size,path:canonical.split(path.sep).join('/')};
}

export function readReferencePrefix(reference,maxBytes){
 const buffer=Buffer.alloc(Math.min(reference.size,maxBytes));
 const fd=fs.openSync(reference.file,'r');
 try{
  let offset=0;
  while(offset<buffer.length){
   const count=fs.readSync(fd,buffer,offset,buffer.length-offset,offset);
   if(!count)break;
   offset+=count;
  }
  const bytes=buffer.subarray(0,offset);
  const truncated=reference.size>offset;
  const decoder=new StringDecoder('utf8');
  return {text:bytes.includes(0)?'':truncated?decoder.write(bytes):decoder.end(bytes),truncated};
 }finally{fs.closeSync(fd);}
}
