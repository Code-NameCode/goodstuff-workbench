import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {inspectProjectFolder} from '../server/project-sources.mjs';

test('project inspection reports available scripts without executing them',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'work-inspect-'));
 try{
  fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({dependencies:{react:'*'},devDependencies:{vite:'*'},scripts:{build:'exit 1'}}));
  fs.mkdirSync(path.join(dir,'.git'));
  const result=inspectProjectFolder(dir);
  assert.deepEqual(result.frameworks,['Node.js','React','Vite']);
  assert.deepEqual(result.scripts,['build']);
  assert.equal(result.git,true);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
