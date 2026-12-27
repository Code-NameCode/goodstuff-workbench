import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createSelfEdit} from '../server/self-edit.mjs';

test('self-edit source selection validates and persists the checkout',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-source-'));
 const old=process.env.WORKBENCH_SELF_SOURCE;delete process.env.WORKBENCH_SELF_SOURCE;
 try{
  const checkout=path.join(dir,'checkout'),db={};let changes=0;
  const options={root:dir,data:dir,db,changed:()=>changes++,broadcast:()=>{},workspace:{},busy:()=>false};
  const edit=createSelfEdit(options);
  assert.equal(edit.status().available,false);
  assert.throws(()=>edit.configureSource('relative'));
  assert.throws(()=>edit.configureSource(dir));
  for(const file of ['src/main.jsx','package.json','node_modules/vite/bin/vite.js']){
   const target=path.join(checkout,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,'');
  }
  const status=edit.configureSource(checkout);
  assert.equal(status.available,true);assert.equal(changes,1);
  assert.equal(createSelfEdit(options).status().sourcePath,fs.realpathSync(checkout));
  process.env.WORKBENCH_SELF_SOURCE=checkout;
  assert.throws(()=>edit.configureSource(checkout),/controlled/);
 }finally{
  if(old===undefined)delete process.env.WORKBENCH_SELF_SOURCE;else process.env.WORKBENCH_SELF_SOURCE=old;
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
