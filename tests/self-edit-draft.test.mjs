import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createSelfEdit} from '../server/self-edit.mjs';

test('incomplete self-edit draft restores missing frontend files without overwriting edits',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-draft-'));
 try{
  const base=path.join(dir,'self-edit','baseline'),draft=path.join(dir,'self-edit','source');
  fs.mkdirSync(path.join(base,'src'),{recursive:true});fs.mkdirSync(draft,{recursive:true});
  fs.writeFileSync(path.join(base,'src','main.jsx'),'frontend');
  fs.writeFileSync(path.join(base,'index.html'),'baseline');
  fs.writeFileSync(path.join(draft,'index.html'),'user edit');
  const db={selfEdit:{projectId:'self',status:'idle'},projects:[{id:'self',kind:'self'}]};
  const edit=createSelfEdit({root:dir,data:dir,db,changed:()=>{},broadcast:()=>{},workspace:{},busy:()=>false});
  edit.ensureDraft();
  assert.equal(fs.readFileSync(path.join(draft,'src','main.jsx'),'utf8'),'frontend');
  assert.equal(fs.readFileSync(path.join(draft,'index.html'),'utf8'),'user edit');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
