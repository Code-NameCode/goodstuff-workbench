import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {connectionService} from '../server/connections.mjs';

test('OAuth, encrypted settings, refresh and connected reads',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-connectors-'));
 const oldFetch=globalThis.fetch,oldKey=process.env.WORKBENCH_VAULT_KEY,oldBase=process.env.WORKBENCH_OAUTH_BASE;
 process.env.WORKBENCH_VAULT_KEY=randomBytes(32).toString('base64');
 process.env.WORKBENCH_OAUTH_BASE='http://127.0.0.1:4317';
 let refreshes=0,tokenRequests=[],requests=[],revokeToken,completeExchange,startedExchange;
 const response=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
 globalThis.fetch=async(input,opts={})=>{
  const url=new URL(input);requests.push(url);
  if(url.pathname==='/revoke'){revokeToken=opts.body.get('token');return response({});}
  if(url.pathname.includes('token')){
   const form=opts.body;tokenRequests.push({form,headers:opts.headers});
   if(form.get('code')==='slow')return new Promise(resolve=>{completeExchange=()=>resolve(response({access_token:'stale'}));startedExchange();});
   if(form.get('grant_type')==='refresh_token'){refreshes++;return response({access_token:'fresh',refresh_token:'rotated',expires_in:3600});}
   return response({access_token:'access',refresh_token:'refresh',expires_in:1});
  }
  if(url.hostname==='www.googleapis.com'&&url.pathname==='/drive/v3/files')return response({files:[{id:'doc_1',name:'A document',mimeType:'application/vnd.google-apps.document'}],nextPageToken:'next'});
  if(url.pathname==='/drive/v3/files/doc_1')return response({id:'doc_1',name:'A document',mimeType:'application/vnd.google-apps.document'});
  if(url.pathname.endsWith('/export'))return new Response('Document text');
  if(url.hostname==='api.canva.com')return response({items:[{id:'design_1',title:'Design',urls:{view_url:'https://www.canva.com/design/design_1'}}],continuation:'more'});
  if(url.pathname.includes('/calendar/'))return response({items:[{id:'event_1',summary:'Meeting',start:{date:'2026-12-26'}}]});
  if(url.hostname==='graph.microsoft.com')return response({value:[{id:'file_1',name:'File'}]});
  if(url.pathname.endsWith('/messages'))return response({messages:[{id:'msg_1',threadId:'thread_1'}]});
  if(url.pathname.endsWith('/threads/thread_1'))return response({id:'thread_1',messages:[{id:'msg_1',threadId:'thread_1',payload:{headers:[{name:'Subject',value:'Hello'}]}}]});
  if(url.hostname==='youtube.googleapis.com'&&url.pathname.endsWith('/playlists')){
   assert.ok(url.searchParams.has('id')||url.searchParams.get('mine')==='true');
   return response({items:[{id:'PL_fixture',snippet:{title:'Daily music'},contentDetails:{itemCount:1}}],nextPageToken:'playlist-cursor'});
  }
  if(url.hostname==='youtube.googleapis.com'&&url.pathname.endsWith('/playlistItems')){
   assert.equal(url.searchParams.get('playlistId'),'PL_fixture');
   return response({items:[{id:'entry',snippet:{title:'Track metadata',videoOwnerChannelTitle:'Artist'}}],nextPageToken:'item-cursor'});
  }
  throw Error('Unexpected URL '+url);
 };
 try{
  const service=connectionService(dir);
  service.configure('gmail',{clientId:'google-client',clientSecret:'google-secret'});
  service.configure('canva',{clientId:'canva-client',clientSecret:'canva-secret'});
  service.configure('onedrive',{clientId:'ms-client'});
  assert.throws(()=>service.configure('ytmusic',{clientId:'google-client'}),/separate OAuth client/);
  service.configure('ytmusic',{clientId:'youtube-client'});
  for(const id of ['gmail','gdrive','gcalendar','canva','onedrive','ytmusic']){
   const auth=new URL(await service.begin(id));
   assert.equal(auth.searchParams.get('code_challenge_method'),id==='canva'?'s256':'S256');
   await assert.rejects(service.callback(id,new URL('http://localhost/?state=wrong&code=bad')));
   await service.callback(id,new URL('http://localhost/?state='+auth.searchParams.get('state')+'&code=code'));
   const verifier=tokenRequests.at(-1).form.get('code_verifier');
   assert.equal(createHash('sha256').update(verifier).digest('base64url'),auth.searchParams.get('code_challenge'));
  }
  const [a,b]=await Promise.all([service.browse('gdrive',"Sam's \\ files"),service.browse('gdrive')]);
  assert.equal(refreshes,1);
  assert.equal(a.next,'next');assert.equal(b.items[0].id,'doc_1');
  assert.match(requests.find(u=>u.pathname==='/drive/v3/files').searchParams.get('q'),/Sam\\'s/);
  assert.equal((await service.read('gdrive','doc_1')).text,'Document text');
  assert.equal((await service.browse('gmail')).items[0].title,'Hello');
  assert.equal((await service.browse('canva','design')).next,'more');
  assert.equal((await service.browse('gcalendar')).items[0].title,'Meeting');
  assert.equal((await service.browse('onedrive')).items[0].title,'File');
  const playlists=await service.browse('ytmusic');
  assert.equal(playlists.items[0].title,'Daily music');assert.equal(playlists.next,'playlist-cursor');
  const playlist=await service.read('ytmusic','PL_fixture');
  assert.equal(playlist.url,'https://music.youtube.com/playlist?list=PL_fixture');
  assert.equal(playlist.items[0].title,'Track metadata');assert.equal(playlist.next,'item-cursor');
  assert.equal(service.list().find(c=>c.id==='ytmusic').agentAccess,false);
  await assert.rejects(service.read('gdrive','../secret'));
  for(const name of ['connections.enc','connection-clients.enc']){
   const bytes=fs.readFileSync(path.join(dir,name));assert.ok(!bytes.includes(Buffer.from('secret')));assert.ok(!bytes.includes(Buffer.from('refresh')));
  }
  assert.ok(connectionService(dir).list().filter(c=>c.id!=='github').every(c=>c.connected));
  await service.disconnect('ytmusic');assert.equal(revokeToken,'rotated');
  assert.equal(service.list().find(c=>c.id==='gmail').connected,true);
  await assert.rejects(service.browse('ytmusic'),/Connect/);
  const denied=new URL(await service.begin('ytmusic'));
  const callback=(auth,params)=>new URL('http://localhost/?'+new URLSearchParams({state:auth.searchParams.get('state'),...params}));
  await assert.rejects(service.callback('ytmusic',callback(denied,{error:'access_denied'})));
  assert.equal(service.signInStatus('ytmusic').status,'declined');
  const pending=await service.begin('ytmusic',{includeAttempt:true});
  const started=new Promise(resolve=>{startedExchange=resolve;});
  const consent=service.callback('ytmusic',callback(new URL(pending.url),{code:'slow'}));
  await started;
  await assert.rejects(service.callback('ytmusic',callback(new URL(pending.url),{code:'replay'})));
  service.cancel('ytmusic',pending.attemptId);completeExchange();
  await assert.rejects(consent,/cancelled or expired/);
  assert.equal(service.list().find(c=>c.id==='ytmusic').connected,false);
  await service.disconnect('gmail');assert.equal(service.list().find(c=>c.id==='gmail').connected,false);
  service.close();
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.WORKBENCH_VAULT_KEY;else process.env.WORKBENCH_VAULT_KEY=oldKey;
  if(oldBase===undefined)delete process.env.WORKBENCH_OAUTH_BASE;else process.env.WORKBENCH_OAUTH_BASE=oldBase;
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
