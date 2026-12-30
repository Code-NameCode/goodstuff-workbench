import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createPollinationsImages,saveProjectImage} from '../server/pollinations-images.mjs';

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/P9sAAAAASUVORK5CYII=','base64');
test('Classic requests are encoded, bounded and rate limited',async()=>{
 let time=1000,calls=0,requested;
 const service=createPollinationsImages({clock:()=>time,fetchImage:async url=>{calls++;requested=url;return new Response(png,{headers:{'content-type':'image/png'}});}});
 const result=await service.generate('A fox in space');
 assert.deepEqual(result.bytes,png);assert.equal(result.extension,'.png');
 assert.equal(requested.hostname,'image.pollinations.ai');assert.match(requested.pathname,/A%20fox%20in%20space/);
 assert.equal(requested.searchParams.get('width'),'768');
 await assert.rejects(()=>service.generate('Again'),e=>e.status===429&&e.retryAfter===45);
 assert.equal(calls,1);time+=45000;await service.generate('Again');assert.equal(calls,2);
 await assert.rejects(()=>service.generate('x'.repeat(1001)),/1,000/);
});
test('invalid responses and upstream errors are reported',async()=>{
 const invalid=createPollinationsImages({fetchImage:async()=>new Response('not an image',{headers:{'content-type':'image/png'}})});
 await assert.rejects(()=>invalid.generate('test'),/invalid image/);
 const limited=createPollinationsImages({fetchImage:async()=>new Response('',{status:429,headers:{'retry-after':'60'}})});
 await assert.rejects(()=>limited.generate('test'),e=>e.status===429&&e.retryAfter>=60);
 const offline=createPollinationsImages({fetchImage:async()=>{throw Error('network');}});
 await assert.rejects(()=>offline.generate('test'),/Could not reach/);
});
test('project copies use unique paths and reject unsafe directories',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pollinations-project-'));
 try{
  const one=saveProjectImage(dir,png,'.png'),two=saveProjectImage(dir,png,'.png');
  assert.notEqual(one,two);assert.deepEqual(fs.readFileSync(path.join(dir,one)),png);
  const other=path.join(dir,'other');fs.mkdirSync(other);fs.writeFileSync(path.join(other,'generated-images'),'file');
  assert.throws(()=>saveProjectImage(other,png,'.png'),/safe project directory/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('host route stores image in chat and project and serves a download',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pollinations-host-'));
 process.env.WORKBENCH_DATA=dir;
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(input,options)=>String(input).startsWith('https://image.pollinations.ai/')
  ?new Response(png,{headers:{'content-type':'image/png'}}):originalFetch(input,options);
 const {startServer}=await import('./work-server-fixture.mjs');
 const server=startServer(0);await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 async function post(route,data){const r=await originalFetch(base+'/api/'+route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});assert.ok(r.ok,await r.clone().text());return r.json();}
 try{
  const project=await post('projects',{name:'Images'});
  const session=await post('image-generation',{projectId:project.id,prompt:'A fox'});
  let saved;
  for(let i=0;i<100;i++){
   const state=await (await originalFetch(base+'/api/state')).json();
   saved=state.sessions.find(s=>s.id===session.id);if(saved.status!=='running')break;
   await new Promise(r=>setTimeout(r,20));
  }
  assert.equal(saved.status,'completed');
  const file=saved.messages.at(-1).files[0];assert.equal(file.kind,'generated-image');
  assert.match(file.projectFile,/^generated-images\//);
  assert.deepEqual(fs.readFileSync(path.join(project.path,file.projectFile)),png);
  const url=base+'/api/session/file?'+new URLSearchParams({session:session.id,file:file.id,download:'1'});
  const response=await originalFetch(url);assert.match(response.headers.get('content-disposition'),/attachment/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
  const repeated=await post('image-generation',{sessionId:session.id,prompt:'Another fox'});
  let failed;
  for(let i=0;i<100;i++){failed=(await (await originalFetch(base+'/api/state')).json()).sessions.find(s=>s.id===repeated.id);if(failed.status!=='running')break;await new Promise(r=>setTimeout(r,20));}
  assert.equal(failed.messages.at(-1).imageGeneration.status,'failed');
  assert.match(failed.messages.at(-1).text,/45 seconds/);
 }finally{globalThis.fetch=originalFetch;await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
