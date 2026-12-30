import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validModel,projectFiles,skillsFor,expandContext,modelsFor} from '../server/composer.mjs';
import {createWorkspace} from '../server/workspace.mjs';
import {referenceFileLimit} from '../server/reference-files.mjs';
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

test('project file references accept 5 MB by default and keep model context bounded',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-reference-size-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const large=path.join(dir,'large.txt');
 fs.writeFileSync(large,'First line\nSecond line\n'+'x'.repeat(5_000_000-23));
 assert.equal(fs.statSync(large).size,5_000_000);
 fs.writeFileSync(path.join(dir,'.env'),'PRIVATE=1');
 const db={settings:{},projects:[{id:'p',path:dir}]};
 const workspace=createWorkspace({db,findProject:()=>db.projects[0],safeFile:(_id,relative)=>path.join(dir,relative),changed:()=>{},broadcast:()=>{}});
 const draft={projectId:'p',kind:'file',locator:{path:'large.txt'}};
 const saved=workspace.reference(draft);
 assert.equal(saved.locator.excerpt,true);assert.match(saved.text,/Second line/);
 assert.ok(workspace.refs('p',[saved.id]).length<8500);
 const explicit=workspace.reference({...draft,locator:{...draft.locator,startLine:2,endLine:2}});
 assert.equal(explicit.text,'Second line');
 const expanded=expandContext(dir,'Inspect @{large.txt}',[],referenceFileLimit(db.settings));
 assert.match(expanded,/Read relevant sections from the project file/);assert.ok(expanded.length<8500);
 assert.throws(()=>expandContext(dir,'Inspect @{.env}',[]),/Invalid project reference/);
 fs.appendFileSync(large,'!');
 assert.throws(()=>workspace.reference(draft),/exceeds 5 MB/);
 db.settings.referenceFileMB=6;
 assert.ok(workspace.reference(draft).locator.excerpt);
 db.settings.referenceFileMB=1;
 assert.throws(()=>expandContext(dir,'Inspect @{large.txt}',[],referenceFileLimit(db.settings)),/exceeds 1 MB/);
 assert.match(workspace.refs('p',[saved.id]),/First line/);
});
