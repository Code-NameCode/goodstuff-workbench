import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const modes=new Set(['quick','deep','extended']);
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;
});
function crc32(data){
 let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;
}
// Store entries without compression so exports require no additional runtime packages.
export function zipFiles(files){
 const local=[],central=[];let offset=0;
 for(const [name,value] of files){
  const filename=Buffer.from(name),data=Buffer.from(value),crc=crc32(data);
  const h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);
  h.writeUInt32LE(crc,14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(filename.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);
  c.writeUInt32LE(crc,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(filename.length,28);c.writeUInt32LE(offset,42);
  local.push(h,filename,data);central.push(c,filename);offset+=h.length+filename.length+data.length;
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);
 end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,directory,end]);
}
export function researchBundle(run){
 if(!run.report)throw Error('Report is not ready');
 const files=[['research-'+run.id+'.md',Buffer.from(run.report)]];
 if(run.template?.format==='goodstuff-v1'&&modes.has(run.mode)){
  for(const kind of ['banner','logo']){
   const name=run.mode+'-'+kind+'.svg';
   const candidates=[path.join(root,'public','research-templates',name),path.join(root,'dist','research-templates',name)];
   const file=candidates.find(p=>fs.existsSync(p));if(!file)throw Error('Report asset is unavailable');
   files.push([name,fs.readFileSync(file)]);
  }
 }
 return zipFiles(files);
}
