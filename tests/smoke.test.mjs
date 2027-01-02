import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
test('workspace API creates projects, sessions, schedules and restricts file paths',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-test-'));
 process.env.WORKBENCH_DATA=dir;
 const {startServer}=await import('./work-server-fixture.mjs');
 const server=startServer(0);
 await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const post=async(route,data)=>{const r=await fetch(base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()];};
 try{
  const state=await (await fetch(base+'/api/state')).json();
  assert.equal(state.projects.length,0);
  const [status,p]=await post('projects',{name:'Test project'});assert.equal(status,201);
  const [ss,s]=await post('sessions',{projectId:p.id,agent:'missing',prompt:'Hello'});assert.equal(ss,201);assert.equal(s.messages[0].text,'Hello');
  const [sc]=await post('schedules',{projectId:p.id,agent:'codex',prompt:'Review',name:'Review',frequency:'daily'});assert.equal(sc,201);
  const traversal=await fetch(base+'/api/files?project='+p.id+'&path=../../');assert.equal(traversal.status,400);
  const forbidden=await fetch(base+'/api/state',{headers:{Origin:'https://evil.example'}});assert.equal(forbidden.status,403);
  fs.writeFileSync(path.join(p.path,'index.html'),'<h1>Project preview</h1>');
  fs.writeFileSync(path.join(p.path,'.env'),'FIXTURE=private');
  const preview=await fetch(base+'/api/project-preview',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({projectId:p.id,action:'open'})});
  assert.equal(preview.status,200);
  const {url}=await preview.json(),previewOrigin=new URL(url).origin;
  assert.notEqual(previewOrigin,base);
  assert.match(await (await fetch(url)).text(),/Project preview/);
  assert.equal((await fetch(previewOrigin+'/.env')).status,404);
  assert.equal((await fetch(base+'/api/state',{headers:{Origin:previewOrigin}})).status,403);
  const video=Buffer.from('test video bytes');
  fs.writeFileSync(path.join(p.path,'sample clip.MP4'),video);
  const query=new URLSearchParams({project:p.id,path:'sample clip.MP4'});
  const metadata=await (await fetch(base+'/api/files?'+query)).json();
  assert.equal(metadata.type,'video');
  assert.equal(metadata.content,undefined);
  const videoUrl=base+'/api/video?'+query;
  const head=await fetch(videoUrl,{method:'HEAD'});
  assert.equal(head.headers.get('content-type'),'video/mp4');
  assert.equal(head.headers.get('accept-ranges'),'bytes');
  assert.equal(head.headers.get('content-length'),String(video.length));
  assert.deepEqual(Buffer.from(await (await fetch(videoUrl)).arrayBuffer()),video);
  for(const [range,start,end] of [['bytes=2-5',2,5],['bytes=13-',13,15],['bytes=-4',12,15]]){
   const partial=await fetch(videoUrl,{headers:{Range:range}});
   assert.equal(partial.status,206);
   assert.equal(partial.headers.get('content-range'),`bytes ${start}-${end}/${video.length}`);
   assert.deepEqual(Buffer.from(await partial.arrayBuffer()),video.subarray(start,end+1));
  }
  const invalid=await fetch(videoUrl,{headers:{Range:'bytes=99-100'}});
  assert.equal(invalid.status,416);
  assert.equal(invalid.headers.get('content-range'),'bytes */'+video.length);
  assert.equal((await fetch(videoUrl,{headers:{Origin:previewOrigin}})).status,403);
  assert.equal((await fetch(base+'/api/video?'+new URLSearchParams({project:p.id,path:'../outside.mp4'}))).status,400);
 }finally{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
