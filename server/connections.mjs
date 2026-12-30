import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
import http from 'node:http';
import {createConnectorReads} from './connector-reads.mjs';
import {githubConnector} from './github-connector.mjs';
const providers={
 github:{name:'GitHub',prefix:'GITHUB',scope:'Repository access granted by your token'},
 gmail:{name:'Gmail',prefix:'GOOGLE',authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/gmail.readonly',list:'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=20'},
 gdrive:{name:'Google Drive',prefix:'GOOGLE',authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/drive.readonly'},
 gcalendar:{name:'Google Calendar',prefix:'GOOGLE',authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/calendar.events.readonly'},
 ytmusic:{name:'YouTube Music',prefix:'YOUTUBE',authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/youtube.readonly'},
 onedrive:{name:'OneDrive',prefix:'MICROSOFT',authorize:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',scope:'offline_access Files.Read',list:'https://graph.microsoft.com/v1.0/me/drive/root/children'},
 canva:{name:'Canva',prefix:'CANVA',authorize:'https://www.canva.com/api/oauth/authorize',token:'https://api.canva.com/rest/v1/oauth/token',scope:'design:meta:read',list:'https://api.canva.com/rest/v1/designs'}
};
export function connectionService(data,{onChange=()=>{}}={}){
 const attempts=new Map(),tokens=new Map(),refreshing=new Map(),credentials=new Map(),disconnecting=new Set();const file=path.join(data,'connections.enc');
 const configFile=path.join(data,'connection-clients.enc');
 let callbackServer,starting;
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
 if(persistent&&fs.existsSync(configFile)){try{for(const [k,v] of Object.entries(JSON.parse(decrypt(fs.readFileSync(configFile)))))credentials.set(k,v);}catch{console.error('Could not unlock connector credentials.');}}
 function save(){if(persistent){const tmp=file+'.tmp';fs.writeFileSync(tmp,encrypt(JSON.stringify(Object.fromEntries(tokens))),{mode:0o600});fs.renameSync(tmp,file);}}
 function saveConfig(){if(!persistent)throw Error('Secure storage is required.');const tmp=configFile+'.tmp';fs.writeFileSync(tmp,encrypt(JSON.stringify(Object.fromEntries(credentials))),{mode:0o600});fs.renameSync(tmp,configFile);}
 function config(id){const p=providers[id];if(!p)throw Error('Unknown connection');const saved=credentials.get(p.prefix);return {...p,client:saved?.client??process.env[p.prefix+'_CLIENT_ID'],secret:saved?.secret??process.env[p.prefix+'_CLIENT_SECRET']};}
 function redirect(id){return (process.env.WORKBENCH_OAUTH_BASE||'http://127.0.0.1:4318').replace(/\/$/,'')+'/api/oauth/callback/'+id;}
 async function listen(hostPort){
  if(process.env.WORKBENCH_OAUTH_BASE||hostPort===4318||callbackServer?.listening)return;
  if(starting)return starting;
  starting=new Promise((resolve,reject)=>{
   const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,'http://127.0.0.1:4318'),match=u.pathname.match(/^\/api\/oauth\/callback\/([a-z]+)$/);
    if(req.method!=='GET'||!match){res.writeHead(404).end();return;}
    try{await callback(match[1],u);res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end('<h2>Connection completed</h2><p>Return to Goodstuff-Work.</p>');}
    catch{res.writeHead(400,{'Content-Type':'text/html','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end('<h2>Sign-in did not complete</h2><p>Return to Goodstuff Work for details.</p>');}
   });
   server.once('error',error=>{starting=null;reject(Error('Could not start OAuth callback on port 4318: '+error.message));});
   server.listen(4318,'127.0.0.1',()=>{callbackServer=server;server.unref();resolve();});
  });
  return starting;
 }
 async function exchange(id,params,p=config(id)){
  const form=new URLSearchParams({...params,client_id:p.client});
  const headers={'Content-Type':'application/x-www-form-urlencoded'};
  if(id==='canva')headers.Authorization='Basic '+Buffer.from(p.client+':'+p.secret).toString('base64');
  else if(p.secret)form.set('client_secret',p.secret);
  const r=await fetch(p.token,{method:'POST',headers,body:form,redirect:'error',signal:AbortSignal.timeout(15000)});const j=await r.json();
  if(!r.ok||!j.access_token){const error=Error('OAuth token exchange failed. Check the client configuration and redirect URL.');error.invalidGrant=j.error==='invalid_grant';throw error;}
  return {...j,expires:Date.now()+(j.expires_in||3600)*1000};
 }
 async function access(id){
  let t=tokens.get(id);if(!t||disconnecting.has(id))throw Error('Connect this account first');
  if(t.expires<Date.now()+60000){
   if(!t.refresh_token)throw Error('Reconnect this account');
   if(refreshing.get(id)?.previous!==t){
    const previous=t;
    const renewal={previous,promise:(async()=>{
     try{
      const fresh=await exchange(id,{grant_type:'refresh_token',refresh_token:previous.refresh_token});
      if(tokens.get(id)!==previous||disconnecting.has(id))throw Error('Connection changed. Try again.');
      const next={...previous,...fresh,refresh_token:fresh.refresh_token||previous.refresh_token};
      storeToken(id,next);return next;
     }catch(error){
      if(error.invalidGrant&&tokens.get(id)===previous&&!disconnecting.has(id)){
       storeToken(id,null);if(signInStatus(id)?.status!=='pending')setAttempt(id,{status:'expired'});onChange();throw Error('Reconnect this account');
      }
      throw error;
     }
    })().finally(()=>{if(refreshing.get(id)===renewal)refreshing.delete(id);})};
    refreshing.set(id,renewal);
   }
   t=await refreshing.get(id).promise;
  }
  return t.access_token;
 }
 async function request(id,url){
  const allowed={gmail:'gmail.googleapis.com',gdrive:'www.googleapis.com',gcalendar:'www.googleapis.com',canva:'api.canva.com',onedrive:'graph.microsoft.com',ytmusic:'youtube.googleapis.com'};
  const u=new URL(url);if(u.protocol!=='https:'||u.hostname!==allowed[id]||u.port||u.username||u.password)throw Error('Invalid connector endpoint.');
  const token=await access(id);
  const r=await fetch(u,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error(providers[id].name+' returned HTTP '+r.status+(r.status===401?'. Reconnect this account.':''));
  return r;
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
 async function gmailRecent(query=''){
  const j=await gmail('messages',{q:String(query).slice(0,500),maxResults:'15'});
  const threads=[...new Set((j.messages||[]).map(m=>m.threadId))];
  const out=await Promise.all(threads.map(async id=>{const t=await gmailThread(id),m=t.messages.at(-1);return m?{id:t.id,...m}:null;}));return out.filter(Boolean);
 }
 async function gmailThread(id){const t=await gmail('threads/'+safeId(id),{format:'full'});return {id:t.id,messages:(t.messages||[]).slice(-25).map(message)};}
 async function gmailBrowse(query='',cursor=''){
  const j=await gmail('messages',{q:String(query).slice(0,500),maxResults:'15',...(cursor?{pageToken:cursor}:{})});
  const ids=[...new Set((j.messages||[]).map(m=>m.threadId).filter(Boolean))];
  const items=await Promise.all(ids.map(async id=>{const t=await gmailThread(id),m=t.messages.at(-1);return m?{id,title:m.subject,subtitle:m.from+' · '+m.date}:null;}));
  return {items:items.filter(Boolean),next:j.nextPageToken||null};
 }
 const reads=createConnectorReads({request,gmailBrowse,gmailThread});
 const github=()=>{const t=tokens.get('github');if(!t)throw Error('Connect GitHub first');return githubConnector(t.access_token);};
 function storeToken(id,token){
  const previous=tokens.get(id);
  if(token)tokens.set(id,token);else tokens.delete(id);
  try{save();}catch(error){if(previous)tokens.set(id,previous);else tokens.delete(id);throw error;}
 }
 function setAttempt(id,next){
  clearTimeout(attempts.get(id)?.timer);
  if(next)attempts.set(id,next);else attempts.delete(id);
 }
 function signInStatus(id){
  const attempt=attempts.get(id);
  if(!attempt)return null;
  if(attempt.status==='pending'&&attempt.expires<=Date.now())setAttempt(id,{status:'expired'});
  const {status,attemptId}=attempts.get(id);
  return {status,attemptId};
 }
 async function callback(id,url){
  const p=attempts.get(id),code=url.searchParams.get('code');
  if(!p||signInStatus(id).status!=='pending'||!p.state||p.state!==url.searchParams.get('state'))throw Error('Invalid or expired authorization');
  p.state=null;
  if(!code){
   setAttempt(id,{status:url.searchParams.get('error')==='access_denied'?'declined':'failed'});onChange();throw Error('Sign-in did not complete');
  }
  try{
   const t=await exchange(id,{grant_type:'authorization_code',code,code_verifier:p.verifier,redirect_uri:p.redirect},p.provider);
   if(attempts.get(id)!==p||signInStatus(id).status!=='pending'||disconnecting.has(id))throw Error('Sign-in was cancelled or expired');
   storeToken(id,t);setAttempt(id);onChange();
  }catch(error){
   if(attempts.get(id)===p){setAttempt(id,{status:'failed'});onChange();}
   throw error;
  }
 }
 return {
  ...reads,gmailRecent,gmailThread,
  githubPublishCredential(){const token=tokens.get('github');return token?{token:token.access_token,account:token.account}:null;},
  async browse(id,query,cursor){return id==='github'?github().browse(query,cursor):reads.browse(id,query,cursor);},
  async githubFile(repo,filePath,signal){return github().file(repo,filePath,signal);},
  async connectToken(id,token){
   if(id!=='github')throw Error('Unsupported token connector.');
   if(!persistent)throw Error('Secure storage is required.');
   const client=githubConnector(String(token||'').trim());const account=await client.account();
   tokens.set(id,{access_token:String(token).trim(),expires:Number.MAX_SAFE_INTEGER,account:account.login});save();onChange();return account;
  },
  async gmailMessages(query='',limit=20){const j=await gmail('messages',{q:String(query).slice(0,500),maxResults:String(Math.min(100,Math.max(1,limit)))});return j.messages||[];},
  async gmailMessage(id){return message(await gmail('messages/'+safeId(id),{format:'full'}));},
  list(){return Object.keys(providers).map(id=>{const p=config(id);return {id,name:p.name,configured:(id==='github'||!!p.client&&(id!=='canva'||!!p.secret))&&persistent,connected:tokens.has(id),account:id==='github'?tokens.get(id)?.account||'':'',secureStorage:persistent,clientId:p.client||'',hasSecret:!!p.secret,redirectUri:id==='github'?'':redirect(id),scope:p.scope,signIn:signInStatus(id),agentAccess:id!=='ytmusic'};});},
  configure(id,{clientId,clientSecret,clearSecret=false}){
   const p=config(id);
   if(!persistent)throw Error('Secure storage is required.');
   const client=String(clientId||'').trim(),secret=String(clientSecret||'').trim();
   if(!client||client.length>512||secret.length>1024||/[\r\n\x00]/.test(client+secret))throw Error('Enter valid OAuth client credentials.');
   const nextSecret=secret||(!clearSecret&&client===p.client?p.secret:'')||'';
   if(id==='canva'&&!nextSecret)throw Error('Canva requires a client secret.');
   if((id==='ytmusic'&&client===config('gmail').client)||(p.prefix==='GOOGLE'&&client===config('ytmusic').client))throw Error('Use a separate OAuth client and Google Cloud project for YouTube Music.');
   if(id==='ytmusic'&&(disconnecting.has(id)||tokens.has(id))&&(client!==p.client||nextSecret!==(p.secret||'')))throw Error('Disconnect YouTube Music before changing its credentials.');
   credentials.set(p.prefix,{client,secret:nextSecret});saveConfig();
   if(client!==p.client||nextSecret!==(p.secret||'')){
    for(const [key,provider] of Object.entries(providers))if(provider.prefix===p.prefix){tokens.delete(key);setAttempt(key);}
    save();
   }
   onChange();
  },
  async begin(id,{hostPort,includeAttempt=false}={}){
   if(id==='github')throw Error('Connect GitHub with a personal access token.');
   const p=config(id);if(!p.client||(id==='canva'&&!p.secret)||!persistent)throw Error('Configure OAuth credentials and secure storage first. See README.');
   if(disconnecting.has(id))throw Error('Wait for the account to disconnect.');
   const redirectUri=redirect(id);
   const state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url');
   const attemptId=randomBytes(16).toString('hex');
   const attempt={status:'pending',attemptId,state,verifier,expires:Date.now()+600000,redirect:redirectUri,provider:p};
   attempt.timer=setTimeout(()=>{if(attempts.get(id)===attempt){setAttempt(id,{status:'expired'});onChange();}},600000);
   attempt.timer.unref();setAttempt(id,attempt);
   try{await listen(hostPort);}
   catch(error){if(attempts.get(id)===attempt){setAttempt(id,{status:'failed'});onChange();}throw error;}
   if(attempts.get(id)!==attempt||disconnecting.has(id))throw Error('Sign-in was cancelled. Try again.');
   const url=new URL(p.authorize);const challenge=createHash('sha256').update(verifier).digest('base64url');
   const params={client_id:p.client,response_type:'code',redirect_uri:redirectUri,scope:p.scope,state,code_challenge:challenge,code_challenge_method:id==='canva'?'s256':'S256'};
   if(p.prefix==='GOOGLE'||p.prefix==='YOUTUBE'){params.access_type='offline';params.prompt='consent';}
   url.search=new URLSearchParams(params).toString();onChange();return includeAttempt?{url:url.href,attemptId}:url.href;
  },
  signInStatus,
  cancel(id,attemptId){
   config(id);const attempt=attempts.get(id);
   if(attempt?.status==='pending'&&attempt.attemptId===attemptId){setAttempt(id);onChange();}
  },
  callback,
  async disconnect(id){
   config(id);
   if(disconnecting.has(id))throw Error('Disconnect is already in progress');
   setAttempt(id);
   const token=tokens.get(id);
   if(id==='ytmusic'&&token){
    disconnecting.add(id);
    try{
     const response=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:token.refresh_token||token.access_token}),redirect:'error',signal:AbortSignal.timeout(15000)});
     const alreadyRevoked=response.status===400&&(await response.json().catch(()=>null))?.error==='invalid_token';
     if(!response.ok&&!alreadyRevoked)throw Error('YouTube Music could not revoke access. Try disconnecting again.');
    }finally{disconnecting.delete(id);}
   }
   storeToken(id,null);onChange();
  },
  close(){
   for(const id of attempts.keys())setAttempt(id);
   callbackServer?.close();callbackServer=null;starting=null;
  },
  async read(id,itemId,cursor){
   if(id==='github'&&itemId!==undefined)return github().read(itemId);
   if(itemId!==undefined)return reads.read(id,itemId,cursor);
   return id==='github'?github().browse():reads.browse(id);
  }
 };
}
