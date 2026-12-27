import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {githubConnector} from '../server/github-connector.mjs';
import {githubAgentTools} from '../server/github-agent-tools.mjs';
import {connectionService} from '../server/connections.mjs';
import {Type} from 'typebox';

test('GitHub token, repository search, files and agent tools',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-github-'));
 const original=globalThis.fetch,oldKey=process.env.WORKBENCH_VAULT_KEY;
 process.env.WORKBENCH_VAULT_KEY=randomBytes(32).toString('base64');
 let urls=[];
 globalThis.fetch=async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer test-token');urls.push(url);
  const repo={full_name:'owner/project',html_url:'https://github.com/owner/project',description:'Example',default_branch:'main'};
  const response=(data,headers={})=>new Response(JSON.stringify(data),{headers});
  if(url.endsWith('/user'))return response({login:'owner'});
  if(url.includes('/user/repos?'))return response([repo],{link:'<https://api.github.com/user/repos?page=2>; rel="next"'});
  if(url.includes('/search/repositories?'))return response({items:[repo]});
  if(url.endsWith('/repos/owner/project'))return response(repo);
  if(url.endsWith('/readme'))return response({content:btoa('# Hello')});
  if(url.includes('/issues?')||url.includes('/pulls?'))return response([]);
  if(url.endsWith('/contents/src/main.js'))return response({path:'src/main.js',encoding:'base64',content:btoa('hello')});
  throw Error('Unexpected '+url);
 };
 try{
  const service=connectionService(dir);
  assert.equal((await service.connectToken('github','test-token')).login,'owner');
  assert.equal(service.list().find(c=>c.id==='github').connected,true);
  assert.ok(!fs.readFileSync(path.join(dir,'connections.enc')).includes(Buffer.from('test-token')));
  const client=githubConnector('test-token');
  assert.equal((await client.browse()).next,'2');
  assert.equal((await service.browse('github','project')).items[0].id,'owner/project');
  assert.match((await service.read('github','owner/project')).text,/Hello/);
  assert.equal((await service.githubFile('owner/project','src/main.js')).text,'hello');
  await assert.rejects(client.file('owner/project','../secret'));
  const tools=githubAgentTools(Type,client);
  assert.equal(tools.length,3);
  assert.match((await tools[1].execute('id',{repository:'owner/project'})).content[0].text,/Hello/);
  service.disconnect('github');assert.equal(service.list().find(c=>c.id==='github').connected,false);
 }finally{
  globalThis.fetch=original;
  if(oldKey===undefined)delete process.env.WORKBENCH_VAULT_KEY;else process.env.WORKBENCH_VAULT_KEY=oldKey;
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
