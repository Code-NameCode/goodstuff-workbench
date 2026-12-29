import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createLibrary} from '../server/library.mjs';

function setup(t){const data=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-library-'));t.after(()=>fs.rmSync(data,{recursive:true,force:true}));return {data,library:createLibrary({data})};}
test('all six sections persist independently and can be edited and deleted',t=>{
 const {data,library}=setup(t);
 const kinds=['reports','templates','prompts','council','designs','extras'];
 for(const kind of kinds){
  const item=library.save({kind,title:kind,content:kind==='templates'?{html:'<main>Hello</main>',css:'body{}',js:'void 0'}:'Saved content',tags:['test','test']});
  assert.deepEqual(item.tags,['test']);assert.equal(library.list(kind).length,1);
  const edited=library.save({title:'Updated '+kind},item.id);assert.equal(edited.title,'Updated '+kind);
 }
 const restored=createLibrary({data});assert.equal(restored.list().length,6);
 const prompt=restored.list('prompts')[0];restored.remove(prompt.id);assert.equal(library.list('prompts').length,0);
 assert.throws(()=>library.get('../outside'));assert.throws(()=>library.save({kind:'templates',title:'Empty',content:{}}));
});
test('extras preserve uploaded files on metadata edits and reject disguised content',t=>{
 const {library}=setup(t);
 const png=Buffer.from([137,80,78,71,13,10,26,10,0,1,2]);
 const item=library.save({kind:'extras',title:'Photo',file:{name:'photo.png',data:png.toString('base64')}});
 library.save({title:'Renamed'},item.id);assert.deepEqual(library.file(item.id).bytes,png);
 assert.equal(library.get(item.id).file.mime,'image/png');
 assert.throws(()=>library.save({kind:'extras',title:'Bad',file:{name:'bad.png',data:Buffer.from('<script>').toString('base64')}}));
 assert.throws(()=>library.save({kind:'extras',title:'Bad',file:{name:'bad.html',data:Buffer.from('hello').toString('base64')}}));
 library.remove(item.id);assert.throws(()=>library.file(item.id));
});
test('saved source metadata and content remain a snapshot',t=>{
 const {library}=setup(t);
 const item=library.save({kind:'reports',title:'Report',content:'# Findings',source:{kind:'reports',id:'source-id',mode:'deep'}});
 library.save({description:'Reference'},item.id);
 assert.equal(library.get(item.id).content,'# Findings');assert.equal(library.get(item.id).source.id,'source-id');
});
