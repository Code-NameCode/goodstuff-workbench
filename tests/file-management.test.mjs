import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createFileManagement} from '../server/file-management.mjs';

test('project files can be created, uploaded, renamed and deleted',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'wb-files-')),events=[];
 const manager=createFileManagement({findProject:()=>({path:root}),activeProject:()=>{},broadcast:(...event)=>events.push(event)});
 const run=(action,path,name,content)=>manager.mutate({projectId:'p',action,path,name,content});
 try{
  run('create-folder','src');run('create-file','src/main.js');
  assert.equal(fs.readFileSync(path.join(root,'src/main.js'),'utf8'),'');
  run('upload-file','src/data.bin',null,Buffer.from([0,1,2]).toString('base64'));
  assert.deepEqual([...fs.readFileSync(path.join(root,'src/data.bin'))],[0,1,2]);
  run('rename','src/main.js','app.js');assert.ok(fs.existsSync(path.join(root,'src/app.js')));
  run('rename','src','source');assert.ok(fs.existsSync(path.join(root,'source/app.js')));
  assert.throws(()=>run('create-file','source/app.js'),/already exists/);
  assert.throws(()=>run('rename','source/app.js','data.bin'),/already exists/);
  for(const p of ['../outside','/outside','src/../../outside','.git/config','node_modules/x','C:/outside','a\\b'])assert.throws(()=>run('create-file',p));
  assert.throws(()=>run('upload-file','bad.bin',null,'%%%'));
  run('delete','source');assert.equal(fs.existsSync(path.join(root,'source')),false);
  assert.equal(events.at(-1)[0],'files.changed');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
