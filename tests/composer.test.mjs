import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validModel,projectFiles,skillsFor,expandContext,modelsFor} from '../server/composer.mjs';
test('project references and skills expand with bounded paths',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-composer-'));
 try{
  fs.mkdirSync(path.join(dir,'.agents','skills','review'),{recursive:true});
  fs.writeFileSync(path.join(dir,'.agents','skills','review','SKILL.md'),'---\nname: review\ndescription: Review code\n---\nCheck the code.');
  fs.writeFileSync(path.join(dir,'app.ts'),'export const value = 1;');
  fs.writeFileSync(path.join(dir,'.env'),'SECRET=hidden');
  assert.equal(skillsFor(dir).find(s=>s.name==='review').description,'Review code');
  assert.deepEqual(projectFiles(dir,'app'),['app.ts']);
  assert(!projectFiles(dir).includes('.env'));
  const expanded=expandContext(dir,'/review inspect @{app.ts}');
  assert.match(expanded,/Check the code/);assert.match(expanded,/export const value/);
  assert.throws(()=>expandContext(dir,'@{../../etc/passwd}'),/Invalid project reference/);
  assert(validModel('provider/model-1'));assert(!validModel('x & whoami'));
  assert.deepEqual(await modelsFor({id:'codex',installed:false}),[]);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
