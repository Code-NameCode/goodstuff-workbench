import test from 'node:test';
import assert from 'node:assert/strict';
import {publishRepository,gitCommand,githubGitEnvironment} from '../server/github-publish.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {githubRepository} from '../server/github.mjs';

test('GitHub destinations accept HTTPS, SSH and saved repository names',()=>{
 for(const value of ['https://github.com/Owner/Repo.git','git@github.com:Owner/Repo.git','ssh://git@github.com/Owner/Repo.git','Owner/Repo'])assert.equal(githubRepository(value),'Owner/Repo');
 assert.equal(publishRepository({},'git@github.com:Owner/Repo.git'),'Owner/Repo');
 assert.equal(publishRepository({githubRepositories:['Owner/Repo']},'https://example.com/other/repo'),'Owner/Repo');
 assert.equal(publishRepository({githubPublishRepo:'A/B'},'https://github.com/C/D'),'A/B');
 assert.equal(publishRepository({},'https://example.com/other/repo'),null);
});

test('GitHub credentials are scoped to GitHub HTTPS requests',()=>{
 const env=githubGitEnvironment('example-token');
 assert.equal(env.GIT_CONFIG_KEY_0,'http.https://github.com/.extraHeader');
 assert.equal(Buffer.from(env.GIT_CONFIG_VALUE_0.split(' ').at(-1),'base64').toString(),'x-access-token:example-token');
 assert.deepEqual(githubGitEnvironment(null),{});
});

test('Git commands push a branch to a local remote and report failures',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-publish-'));
 const source=path.join(dir,'source'),remote=path.join(dir,'remote.git');fs.mkdirSync(source);
 try{
  await gitCommand(dir,['init','--bare',remote]);
  await gitCommand(source,['init']);
  await gitCommand(source,['-c','user.name=Test','-c','user.email=test@example.com','commit','--allow-empty','-m','Initial']);
  const branch=await gitCommand(source,['symbolic-ref','HEAD']);
  await gitCommand(source,['push',remote,branch+':'+branch]);
  assert.equal(await gitCommand(remote,['rev-parse',branch]),await gitCommand(source,['rev-parse',branch]));
  await assert.rejects(gitCommand(source,['remote','get-url','missing']),/Check the Git output/);
 }finally{if(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep))fs.rmSync(dir,{recursive:true,force:true});}
});
