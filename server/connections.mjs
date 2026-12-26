import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
const providers={
 gmail:{name:'Gmail',prefix:'GOOGLE',authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/gmail.readonly',list:'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=20'},
 onedrive:{name:'OneDrive',prefix:'MICROSOFT',authorize:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',scope:'offline_access Files.Read',list:'https://graph.microsoft.com/v1.0/me/drive/root/children'},
 canva:{name:'Canva',prefix:'CANVA',authorize:'https://www.canva.com/api/oauth/authorize',token:'https://api.canva.com/rest/v1/oauth/token',scope:'design:meta:read',list:'https://api.canva.com/rest/v1/designs'}
};
export function connectionService(data){
 const pending=new Map(),tokens=new Map();const file=path.join(data,'connections.enc');
 const storage=globalThis.workbenchSecretStorage;
 const key=process.env.WORKBENCH_VAULT_KEY?Buffer.from(process.env.WORKBENCH_VAULT_KEY,'base64'):null;
 const persistent=!!storage||key?.length===32;
 function encrypt(s){
  if(storage)return storage.encrypt(s);
  if(key?.length!==32)throw Error('Secure storage unavailable');
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);const out=Buffer.concat([c.update(s,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),out]);
 }
 function decrypt(b){
  if(storage)return storage.decrypt(b);
  const d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString();
 }
 if(persistent&&fs.existsSync(file)){try{for(const [k,v] of Object.entries(JSON.parse(decrypt(fs.readFileSync(file)))))tokens.set(k,v);}catch{console.error('Could not unlock connection vault.');}}
 function save(){if(persistent){const tmp=file+'.tmp';fs.writeFileSync(tmp,encrypt(JSON.stringify(Object.fromEntries(tokens))),{mode:0o600});fs.renameSync(tmp,file);}}
 function config(id){const p=providers[id];if(!p)throw Error('Unknown connection');return {...p,client:process.env[p.prefix+'_CLIENT_ID'],secret:process.env[p.prefix+'_CLIENT_SECRET']};}
 function redirect(id){return (process.env.WORKBENCH_OAUTH_BASE||'http://127.0.0.1:4317')+'/api/oauth/callback/'+id;}
 async function exchange(id,params){
  const p=config(id);const form=new URLSearchParams({...params,client_id:p.client});
  const headers={'Content-Type':'application/x-www-form-urlencoded'};
  if(id==='canva')headers.Authorization='Basic '+Buffer.from(p.client+':'+p.secret).toString('base64');
  else if(p.secret)form.set('client_secret',p.secret);
  const r=await fetch(p.token,{method:'POST',headers,body:form});const j=await r.json();if(!r.ok||!j.access_token)throw Error('OAuth token exchange failed');
  return {...j,expires:Date.now()+(j.expires_in||3600)*1000};
 }
 async function access(id){
  let t=tokens.get(id);if(!t)throw Error('Connect this account first');
  if(t.expires<Date.now()+60000){if(!t.refresh_token)throw Error('Reconnect this account');const fresh=await exchange(id,{grant_type:'refresh_token',refresh_token:t.refresh_token});t={...t,...fresh,refresh_token:fresh.refresh_token||t.refresh_token};tokens.set(id,t);save();}
  return t.access_token;
 }
 async function gmail(endpoint,params={}){
  const token=await access('gmail');
  const url=new URL('https://gmail.googleapis.com/gmail/v1/users/me/'+endpoint);url.search=new URLSearchParams(params).toString();
  const r=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Gmail returned HTTP '+r.status);return r.json();
 }
 function message(m){
  const headers=Object.fromEntries((m.payload?.headers||[]).map(h=>[h.name.toLowerCase(),h.value]));
  const parts=[],attachments=[];
  function walk(p){
   if(!p)return;
   if(p.filename)attachments.push({name:p.filename,mimeType:p.mimeType,size:p.body?.size||0});
   else if(p.body?.data&&['text/plain','text/html'].includes(p.mimeType)){const v=Buffer.from(p.body.data,'base64url').toString('utf8').slice(0,60000);parts.push({mime:p.mimeType,text:v});}
   for(const child of p.parts||[])walk(child);
  }
  walk(m.payload);
  const plain=parts.filter(p=>p.mime==='text/plain').map(p=>p.text).join('\n');
  const html=parts.filter(p=>p.mime==='text/html').map(p=>p.text.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<[^>]*>/g,' ')).join('\n');
  return {id:m.id,threadId:m.threadId,from:headers.from||'',to:headers.to||'',subject:headers.subject||'(No subject)',date:headers.date||'',internalDate:Number(m.internalDate)||0,snippet:m.snippet||'',text:(plain||html||m.snippet||'').slice(0,60000),attachments};
 }
 function safeId(id){if(!/^[a-zA-Z0-9_-]{1,150}$/.test(String(id)))throw Error('Invalid Gmail ID');return id}
 return {
  async gmailMessages(query='',limit=20){const j=await gmail('messages',{q:String(query).slice(0,500),maxResults:String(Math.min(100,Math.max(1,limit)))});return j.messages||[];},
  async gmailMessage(id){return message(await gmail('messages/'+safeId(id),{format:'full'}));},
  async gmailThread(id){const t=await gmail('threads/'+safeId(id),{format:'full'});return {id:t.id,messages:(t.messages||[]).slice(-25).map(message)};},
  async gmailRecent(query=''){const ids=await this.gmailMessages(query,15);const threads=[...new Set(ids.map(m=>m.threadId))];const out=await Promise.all(threads.map(async id=>{const t=await this.gmailThread(id),m=t.messages.at(-1);return m?{id: t.id,...m}:null;}));return out.filter(Boolean);},
  list(){return Object.keys(providers).map(id=>{const p=config(id);return {id,name:p.name,configured:!!p.client&&(id!=='canva'||!!p.secret)&&persistent,connected:tokens.has(id),secureStorage:persistent};});},
  begin(id){
   const p=config(id);if(!p.client||(id==='canva'&&!p.secret)||!persistent)throw Error('Configure OAuth credentials and secure storage first. See README.');
   const state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url');
   pending.set(state,{id,verifier,expires:Date.now()+600000});
   const url=new URL(p.authorize);const challenge=createHash('sha256').update(verifier).digest('base64url');
   const params={client_id:p.client,response_type:'code',redirect_uri:redirect(id),scope:p.scope,state,code_challenge:challenge,code_challenge_method:id==='canva'?'s256':'S256'};
   if(id==='gmail')params.access_type='offline';
   url.search=new URLSearchParams(params).toString();return url.href;
  },
  async callback(id,url){
   const state=url.searchParams.get('state'),p=pending.get(state);pending.delete(state);
   if(!p||p.id!==id||p.expires<Date.now()||!url.searchParams.get('code'))throw Error('Invalid or expired authorization');
   const t=await exchange(id,{grant_type:'authorization_code',code:url.searchParams.get('code'),code_verifier:p.verifier,redirect_uri:redirect(id)});
   tokens.set(id,t);save();
  },
  disconnect(id){config(id);tokens.delete(id);save();},
  async read(id){
   const p=config(id);const token=await access(id);
   const r=await fetch(p.list,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Service returned HTTP '+r.status);return r.json();
  }
 };
}
