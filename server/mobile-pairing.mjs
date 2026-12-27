import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';

const hash=value=>createHash('sha256').update(value).digest('hex');
export function createMobilePairing(data){
 const file=path.join(data,'paired-devices.json');
 let devices=[];
 try{const saved=JSON.parse(fs.readFileSync(file,'utf8'));if(Array.isArray(saved))devices=saved;}catch{}
 const pending=new Map();
 const persist=()=>{const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(devices),{mode:0o600});fs.renameSync(temp,file);};
 function start(){
  for(const [key,item] of pending)if(item.expires<Date.now())pending.delete(key);
  const code=randomBytes(32).toString('base64url');
  pending.set(hash(code),{expires:Date.now()+5*60_000});
  return {code,expires:Date.now()+5*60_000};
 }
 function claim(code,name){
  const key=hash(String(code||'')),entry=pending.get(key);
  if(!entry||entry.expires<Date.now())throw Error('Pairing code expired. Create a new QR code on the laptop.');
  pending.delete(key);
  const secret=randomBytes(32).toString('base64url');
  const device={id:randomUUID(),name:String(name||'Android phone').slice(0,80),created:new Date().toISOString(),lastSeen:new Date().toISOString(),secretHash:hash(secret)};
  devices.push(device);persist();
  return {cookie:device.id+'.'+secret,device:{id:device.id,name:device.name,created:device.created}};
 }
 function identity(cookie){
  const match=/^([a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/.exec(String(cookie||''));
  if(!match)return null;
  const device=devices.find(item=>item.id===match[1]);if(!device)return null;
  const provided=Buffer.from(hash(match[2]),'hex'),stored=Buffer.from(device.secretHash,'hex');
  return timingSafeEqual(provided,stored)?device.id:null;
 }
 function list(){return devices.map(({id,name,created,lastSeen})=>({id,name,created,lastSeen}));}
 function revoke(id){const count=devices.length;devices=devices.filter(item=>item.id!==id);if(devices.length===count)throw Error('Device not found');persist();}
 return {start,claim,identity,list,revoke};
}
