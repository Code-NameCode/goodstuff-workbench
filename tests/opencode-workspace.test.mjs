import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {WebSocket} from 'ws';

test('OpenCode 2 streams through the workspace and completes its server process',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-oc-')),bin=path.join(dir,'bin');fs.mkdirSync(bin);
 const fixture=`const http=require('node:http');
if(process.argv.includes('--version')){console.log('opencode v2.6.7');process.exit(0);}
let events;
const server=http.createServer(async(req,res)=>{
 let body='';for await(const b of req)body+=b;
 if(req.url==='/api/session'){res.end(JSON.stringify({data:{id:'ses_fixture'}}));return;}
 if(req.url==='/api/event'){events=res;res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('data: {"type":"server.connected"}\\n\\n');return;}
 if(req.url.endsWith('/prompt')){
  res.end('{}');
  const send=(type,data)=>events.write('data: '+JSON.stringify({type,data:{sessionID:'ses_fixture',...data}})+'\\n\\n');
  send('session.text.delta',{assistantMessageID:'m',ordinal:0,delta:'Checking. '});
  send('session.tool.input.started',{id:'t',name:'read'});
  setTimeout(()=>{send('session.tool.success',{id:'t',content:[{type:'text',text:'ok'}]});send('session.text.delta',{assistantMessageID:'m',ordinal:1,delta:'Done.'});send('session.execution.succeeded',{});},150);
  return;
 }
 res.writeHead(404);res.end();
});
server.listen(0,'127.0.0.1',()=>console.log('server listening on http://127.0.0.1:'+server.address().port));`;
 fs.writeFileSync(path.join(bin,'fixture.cjs'),fixture);
 if(process.platform==='win32')fs.writeFileSync(path.join(bin,'opencode.cmd'),'@"'+process.execPath+'" "%~dp0fixture.cjs" %*\r\n');
 else fs.writeFileSync(path.join(bin,'opencode'),'#!/usr/bin/env node\n'+fixture,{mode:0o755});
 const oldPath=process.env.PATH;process.env.PATH=bin+path.delimiter+oldPath;process.env.WORKBENCH_DATA=path.join(dir,'data');
 const {startServer}=await import('./work-server-fixture.mjs');const server=startServer(0);await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port,ws=new WebSocket(base.replace('http:','ws:')+'/ws'),updates=[];
 try{
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m.type==='agent.output')updates.push(m.payload.message);});
  const state=await (await fetch(base+'/api/state')).json();
  assert.equal(path.dirname(fs.realpathSync.native(state.agents.find(a=>a.id==='opencode').executable)),fs.realpathSync.native(bin));
  const project=await (await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Stream fixture'})})).json();
  const response=await fetch(base+'/api/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:project.id,agent:'opencode',prompt:'Inspect the project files'})});
  const session=await response.json();let done;
  for(let n=0;n<150;n++){done=(await (await fetch(base+'/api/state')).json()).sessions.find(s=>s.id===session.id);if(done.status!=='running')break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(done.status,'completed',JSON.stringify(done.messages));
  const reply=done.messages.at(-1);
  assert.deepEqual(reply.parts.map(p=>p.type),['text','activity','text']);
  assert.equal(reply.text,'Checking. \n\nDone.');
  assert(updates.some(m=>m.events?.some(e=>e.status==='running')));
 }finally{ws.close();server.closeAllConnections();await new Promise(r=>server.close(r));process.env.PATH=oldPath;fs.rmSync(dir,{recursive:true,force:true});}
});
