import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {WebSocket} from 'ws';

test('Codex app-server streams text, thinking and tools over the workspace socket',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-stream-')),bin=path.join(dir,'bin');fs.mkdirSync(bin);
 const fixture=`const readline=require('node:readline');
if(process.argv.includes('--help')){console.log('--listen');process.exit(0);}
const send=x=>console.log(JSON.stringify(x));
const note=(method,params)=>send({method,params});
const rl=readline.createInterface({input:process.stdin});
rl.on('line',line=>{const r=JSON.parse(line);if(r.id===undefined)return;
 if(r.method==='initialize')send({id:r.id,result:{}});
 if(r.method==='thread/start'||r.method==='thread/resume')send({id:r.id,result:{thread:{id:'thread-1'}}});
 if(r.method==='turn/start'){
  send({id:r.id,result:{}});
  const context=r.params.input[0].text;
  const answer=context.includes('previous session')&&context.includes('Earlier sessions in this project')&&context.includes('Hello world')?'Recalled Hello world':'Hello world';
  note('item/reasoning/summaryTextDelta',{itemId:'r',delta:'Checking'});
  note('item/started',{item:{type:'commandExecution',id:'c',command:'npm test'}});
  note('item/agentMessage/delta',{itemId:'m',delta:'Hello '});
  setTimeout(()=>{note('item/agentMessage/delta',{itemId:'m',delta:'world'});
   note('item/completed',{item:{type:'commandExecution',id:'c',command:'npm test',aggregatedOutput:'passed',exitCode:0}});
   note('item/completed',{item:{type:'agentMessage',id:'m',text:answer}});
   note('turn/completed',{turn:{status:'completed'}});},250);
 }
});`;
 fs.writeFileSync(path.join(bin,'fixture.cjs'),fixture);
 if(process.platform==='win32')fs.writeFileSync(path.join(bin,'codex.cmd'),'@"'+process.execPath+'" "%~dp0fixture.cjs" %*\r\n');
 else{fs.writeFileSync(path.join(bin,'codex'),'#!/usr/bin/env node\n'+fixture,{mode:0o755});}
 const oldPath=process.env.PATH;process.env.PATH=bin+path.delimiter+oldPath;process.env.WORKBENCH_DATA=path.join(dir,'data');
 const notices=[];globalThis.workbenchCompletion=event=>notices.push(event);
 const {startServer}=await import('./work-server-fixture.mjs');const server=startServer(0);await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port,ws=new WebSocket(base.replace('http:','ws:')+'/ws'),updates=[];
 try{
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m.type==='agent.output')updates.push(m.payload.message);});
  const state=await (await fetch(base+'/api/state')).json();
  const selected=state.agents.find(a=>a.id==='codex').executable;
  assert(selected&&path.relative(fs.realpathSync.native(bin),fs.realpathSync.native(selected)).startsWith('codex'),'Fixture must be selected, got '+selected);
  const project=await (await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Stream fixture'})})).json();
  const response=await fetch(base+'/api/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:project.id,agent:'codex',prompt:'Test streaming'})});
  const session=await response.json();let done;
  for(let n=0;n<100;n++){done=(await (await fetch(base+'/api/state')).json()).sessions.find(s=>s.id===session.id);if(done.status!=='running')break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(done.status,'completed',JSON.stringify(done.messages));assert.equal(done.messages.at(-1).text,'Hello world');
  assert(updates.some(m=>m.text==='Hello '));assert(updates.some(m=>m.events?.some(e=>e.type==='thinking')));
  assert.equal(done.messages.at(-1).events.find(e=>e.label==='Command').status,'completed');
  assert.deepEqual(notices.map(({kind,id})=>[kind,id]),[['model',session.id]]);
  const followUp=await (await fetch(base+'/api/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:project.id,agent:'codex',mode:'plan',prompt:'What did we do in the previous session?'})})).json();
  for(let n=0;n<100;n++){done=(await (await fetch(base+'/api/state')).json()).sessions.find(s=>s.id===followUp.id);if(done.status!=='running')break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(done.status,'completed',JSON.stringify(done.messages));assert.equal(done.messages.at(-1).text,'Recalled Hello world');
  assert.deepEqual(notices.map(({kind,id})=>[kind,id]),[['model',session.id],['model',followUp.id]]);
 }finally{delete globalThis.workbenchCompletion;ws.close();server.closeAllConnections();await new Promise(r=>server.close(r));process.env.PATH=oldPath;fs.rmSync(dir,{recursive:true,force:true});}
});
