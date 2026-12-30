import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
test('Codex adapter streams a response and resumes its thread',{skip:process.platform==='win32'},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-agent-'));
 const bin=path.join(dir,'bin');fs.mkdirSync(bin);
 fs.writeFileSync(path.join(bin,'codex'),`#!/usr/bin/env node
let s='';process.stdin.on('data',b=>s+=b);process.stdin.on('end',()=>{
 require('node:fs').writeFileSync(process.env.WORKBENCH_TEST_ARGS,JSON.stringify(process.argv.slice(2)));
 console.log(JSON.stringify({type:'thread.started',thread_id:'test-thread'}));
 console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:process.argv.includes('resume')?'Resumed '+s:'Hello '+s}}));
});`);fs.chmodSync(path.join(bin,'codex'),0o755);
 process.env.WORKBENCH_TEST_ARGS=path.join(dir,'args.json');process.env.PATH=bin+path.delimiter+process.env.PATH;process.env.WORKBENCH_DATA=path.join(dir,'data');
 const {startServer}=await import('./work-server-fixture.mjs');const server=startServer(0);await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port+'/api/';
 const get=async()=>await (await fetch(base+'state')).json();
 const post=async(p,b)=>await (await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})).json();
 async function wait(id){for(let i=0;i<100;i++){const s=(await get()).sessions.find(s=>s.id===id);if(s.status!=='running')return s;await new Promise(r=>setTimeout(r,50));}throw Error('Agent timed out');}
 try{
  const state=await get();assert.equal(state.agents.find(a=>a.id==='codex').installed,true);
  const s=await post('sessions',{projectId:state.projects[0].id,agent:'codex',prompt:'test'});
  const done=await wait(s.id);assert.equal(done.status,'completed');assert.match(done.messages.at(-1).text,/Hello test/);assert.equal(done.remoteId,'test-thread');
  await post('session/action',{id:s.id,action:'send',prompt:'again',model:'test-model',mode:'plan'});const resumed=await wait(s.id);assert.match(resumed.messages.at(-1).text,/Resumed again/);const args=JSON.parse(fs.readFileSync(process.env.WORKBENCH_TEST_ARGS));assert(args.includes('sandbox_mode="read-only"'));assert(args.includes('test-model'));
 }finally{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
