import {randomBytes} from 'node:crypto';
import {workAccess} from '../shared/work-auth-config.mjs';

export function createWorkAuth({check=workAccess}={}){
 const sessions=new Map();
 const cookie=req=>String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('wb_work='))?.slice(8);
 function sameOrigin(req){
  try{
   const origin=req.headers.origin;
   if(origin)return new URL(origin).host===req.headers.host&&!['cross-site','same-site'].includes(req.headers['sec-fetch-site']);
   return !['cross-site','same-site'].includes(req.headers['sec-fetch-site']);
  }catch{return false;}
 }
 async function verify(req){
  if(!sameOrigin(req))return false;
  const id=cookie(req),entry=sessions.get(id);
  if(!entry||entry.expires<Date.now()){sessions.delete(id);return false;}
  // Concurrent requests for the same session share one live access check.
  if(!entry.checking)entry.checking=(async()=>{
   try{
    const status=await check(entry.token);
    if(sessions.get(id)!==entry)return false;
    if(!status?.allowed||entry.expires<=Date.now()){sessions.delete(id);return false;}
    entry.verified=Date.now();return true;
   }catch{if(sessions.get(id)===entry)sessions.delete(id);return false;}
  })().finally(()=>{delete entry.checking;});
  return entry.checking;
 }
 async function establish(req,res,token){
  if(!sameOrigin(req)||typeof token!=='string'||token.length>8192)throw Error('Invalid account request.');
  const status=await check(token);
  if(!status?.allowed)throw Error('Account access is not approved.');
  let expiry;
  try{expiry=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).exp*1000;}catch{}
  if(!Number.isFinite(expiry)||expiry<=Date.now())throw Error('Invalid session.');
  const previous=cookie(req);
  for(const [id,s] of sessions)if(s.expires<=Date.now())sessions.delete(id);
  const id=previous&&sessions.has(previous)?previous:randomBytes(32).toString('base64url');
  sessions.set(id,{token,expires:expiry,verified:Date.now()});
  const secure=req.headers['x-forwarded-proto']==='https'||!!req.socket.encrypted;
  res.setHeader('Set-Cookie','wb_work='+id+'; HttpOnly; SameSite=Strict; Path=/'+(secure?'; Secure':''));
 }
 function close(req,res){sessions.delete(cookie(req));res.setHeader('Set-Cookie','wb_work=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');}
 function active(){return [...sessions.values()].some(s=>s.expires>Date.now()&&Date.now()-s.verified<45000);}
 async function recheck(){
  for(const [id,s] of sessions){
   if(s.expires<=Date.now()){sessions.delete(id);continue;}
   try{
    const status=await check(s.token);
    if(sessions.get(id)!==s)continue;
    if(!status?.allowed){sessions.delete(id);continue;}
    s.verified=Date.now();
   }catch{if(sessions.get(id)===s)sessions.delete(id);}
  }
 }
 return {verify,establish,close,sameOrigin,active,recheck};
}
