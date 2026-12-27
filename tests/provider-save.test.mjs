import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {createPiProviders} from '../server/pi-providers.mjs';
import {discoverProviderModels,openCodeGoBase} from '../server/provider-models.mjs';
import {connectionFrom} from '../standalone/providers.js';

test('bulk provider models persist and remain available after reopening the vault',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-model-save-'));
 const old=process.env.WORKBENCH_VAULT_KEY;
 process.env.WORKBENCH_VAULT_KEY=randomBytes(32).toString('base64');
 try{
  const models=Array.from({length:650},(_,i)=>({id:'vendor/model+'+i,name:'Model '+i}));
  const service=createPiProviders(dir);
  service.upsert({id:'go',name:'Go',api:'openai-completions',baseUrl:openCodeGoBase,apiKey:'fixture-secret',models});
  const reopened=createPiProviders(dir);
  assert.equal(reopened.list().providers[0].models.length,650);
  assert.equal(reopened.models().length,650);
  assert.equal(reopened.get('go').apiKey,'fixture-secret');
  assert.ok(!fs.readFileSync(path.join(dir,'pi-providers.enc')).includes(Buffer.from('fixture-secret')));
  const mobile=connectionFrom({provider:'opencode-go',name:'',base:'',key:'fixture-secret',api:'openai-completions',
   model:models[0].id,models:models.map(m=>m.id),headers:''});
  assert.equal(mobile.models.length,650);
 }finally{
  if(old===undefined)delete process.env.WORKBENCH_VAULT_KEY;else process.env.WORKBENCH_VAULT_KEY=old;
  fs.rmSync(dir,{recursive:true,force:true});
 }
});

test('model discovery follows provider pagination',async()=>{
 const urls=[];
 const models=await discoverProviderModels({baseUrl:'https://example.com/v1'},async url=>{
  urls.push(url);return Response.json(url.includes('pageToken')?{models:[{name:'models/two'}]}:
   {models:[{name:'models/one'}],nextPageToken:'next'});
 });
 assert.deepEqual(models.map(m=>m.id),['one','two']);
 assert.equal(urls.length,2);
});
