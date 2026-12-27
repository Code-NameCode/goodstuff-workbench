import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {browseFolders,existingFolder,cloneProject,updateGitOrigin} from '../server/project-sources.mjs';

test('browse folders, clone a GitHub link and update only the project repository origin',async t=>{
 if(spawnSync('git',['--version']).status!==0)return t.skip('Git is not installed');
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-sources-'));
 const source=path.join(temp,'source'),child=path.join(source,'docs'),destination=path.join(temp,'clone');
 const original={GIT_CONFIG_COUNT:process.env.GIT_CONFIG_COUNT,GIT_CONFIG_KEY_0:process.env.GIT_CONFIG_KEY_0,GIT_CONFIG_VALUE_0:process.env.GIT_CONFIG_VALUE_0};
 try{
  fs.mkdirSync(child,{recursive:true});
  execFileSync('git',['init','-b','main'],{cwd:source,stdio:'ignore'});
  assert.equal(existingFolder(source),fs.realpathSync(source));
  assert(browseFolders(source).folders.some(entry=>entry.name==='docs'));
  assert.throws(()=>existingFolder(path.join(temp,'missing')));
  process.env.GIT_CONFIG_COUNT='1';
  process.env.GIT_CONFIG_KEY_0='url.'+pathToFileURL(source).href+'.insteadOf';
  process.env.GIT_CONFIG_VALUE_0='https://github.com/example/repo.git';
  await cloneProject('example/repo',destination);
  assert(fs.existsSync(path.join(destination,'.git')));
  await assert.rejects(cloneProject('example/repo',destination),/already exists/);
  await assert.rejects(updateGitOrigin(child,'example/other'),/repository root/);
  await updateGitOrigin(destination,'example/other');
  const origin=execFileSync('git',['remote','get-url','origin'],{cwd:destination,encoding:'utf8'}).trim();
  assert.equal(origin,'https://github.com/example/other.git');
 }finally{
  for(const [key,value] of Object.entries(original)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  fs.rmSync(temp,{recursive:true,force:true});
 }
});
