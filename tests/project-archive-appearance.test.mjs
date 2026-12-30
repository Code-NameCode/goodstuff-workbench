import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createTriggers} from '../server/triggers.mjs';

test('archive hides a project, preserves its pin and appearance, and skips missed schedules',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-archive-'));
 process.env.WORKBENCH_DATA=dir;
 const {startServer}=await import('./work-server-fixture.mjs');
 const server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/';
 const request=async(route,method='GET',data)=>{const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});return {status:response.status,value:await response.json()};};
 try{
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/P9sAAAAASUVORK5CYII=';
  const created=await request('projects','POST',{name:'Archive me',appearance:{type:'image',dataUrl:png}});
  assert.equal(created.status,201);
  const project=created.value;
  assert.equal(project.appearance.type,'image');
  assert.equal((await fetch(base+'projects/logo?id='+project.id)).status,200);
  fs.writeFileSync(path.join(project.path,'archive-note.txt'),'Project note');
  assert((await request('search?q=archive-note')).value.some(item=>item.projectId===project.id));
  assert.equal((await request('sessions','POST',{projectId:project.id,agent:'missing',prompt:'Earlier work'})).status,201);
  await request('projects/pin','POST',{id:project.id,pinned:true});
  const due=new Date(Date.now()-60_000).toISOString();
  const schedule=await request('schedules','POST',{projectId:project.id,agent:'codex',prompt:'Check',frequency:'daily',nextRun:due});
  assert.equal(schedule.status,201);
  assert.equal((await request('projects/archive','POST',{id:project.id,action:'archive'})).status,200);
  const hidden=(await request('state')).value;
  assert.equal(hidden.projects.length,0);
  assert.equal(hidden.sessions.length,0);
  assert.equal(hidden.schedules.length,0);
  assert.equal(hidden.archivedProjects[0].id,project.id);
  assert.equal(hidden.archivedProjects[0].sessionCount,1);
  assert.equal((await request('search?q=archive-note')).value.some(item=>item.projectId===project.id),false);
  assert.equal((await request('sessions','POST',{projectId:project.id,prompt:'New work'})).status,400);
  assert.equal((await request('schedules/action','POST',{id:schedule.value.id,action:'run'})).status,400);
  assert.equal((await request('projects/archive','POST',{id:project.id,action:'restore'})).status,200);
  const restored=(await request('state')).value;
  assert.equal(restored.projects[0].pinned,true);
  assert.equal(restored.projects[0].appearance.type,'image');
  assert.equal(restored.schedules.length,1);
  assert(Date.parse(restored.schedules[0].nextRun)>Date.now());
 }finally{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});

test('queued background work waits until an archived project is restored',()=>{
 const project={id:'project',archivedAt:'2026-01-01T00:00:00Z',path:process.cwd()};
 const db={triggers:[],schedules:[],jobs:[{id:'queued',projectId:project.id,status:'queued',prompt:'Check',referenceIds:[],title:'Queued task'}]};
 let started=0;
 const triggers=createTriggers({db,findProject:()=>project,safeFile:()=>'',workspace:{card:()=>{}},connections:{},changed:()=>{},broadcast:()=>{},run:()=>{started++;},agents:()=>[]});
 try{
  triggers.start();assert.equal(started,0);
  project.archivedAt=null;
  triggers.projectArchiveChanged(project.id,true);
  assert.equal(started,1);
 }finally{triggers.stop();}
});
