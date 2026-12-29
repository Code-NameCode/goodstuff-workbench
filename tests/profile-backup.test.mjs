import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {createProfileBackup,applyPendingProfileRestore} from '../server/profile-backup.mjs';

test('encrypted backup restores workspace, external projects and preferences with recovery',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'wb-profile-'));
 const data=path.join(root,'data'),project=path.join(root,'external');
 fs.mkdirSync(data);fs.mkdirSync(project);
 try{
  fs.writeFileSync(path.join(project,'source.txt'),'project source');
  fs.writeFileSync(path.join(data,'workspace.json'),JSON.stringify({projects:[{id:'p1',name:'Project',path:project}],sessions:[]}));
  fs.writeFileSync(path.join(data,'solo-dev.json'),'{"enabled":true}');
  const service=createProfileBackup(data),password='a strong backup password';
  const result=await service.exportFile(password,{'wb-profile':'"Person"'},[{id:'p1',name:'Project',path:project}]);
  assert.equal(fs.readFileSync(result.file).includes(Buffer.from('project source')),false);
  await assert.rejects(service.preview(result.file,'incorrect password'),/Incorrect password/);
  const preview=await service.preview(result.file,password);
  assert.equal(preview.projects.length,1);
  assert.equal(preview.preferences['wb-profile'],'"Person"');
  service.commit(preview.token);
  assert.equal(fs.readFileSync(path.join(project,'source.txt'),'utf8'),'project source');
  applyPendingProfileRestore(data);
  const restored=JSON.parse(fs.readFileSync(path.join(data,'workspace.json'),'utf8'));
  assert.equal(restored.projects[0].path,path.join(data,'projects','p1'));
  assert.equal(fs.readFileSync(path.join(restored.projects[0].path,'source.txt'),'utf8'),'project source');
  assert.ok(fs.existsSync(data+'.profile-recovery'));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('rejects corrupt archives and preserves original data',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'wb-profile-corrupt-')),data=path.join(root,'data');
 fs.mkdirSync(data);fs.writeFileSync(path.join(data,'workspace.json'),'{"projects":[],"sessions":[]}');
 try{
  const service=createProfileBackup(data),result=await service.exportFile('a strong backup password',{},[]);
  const bytes=fs.readFileSync(result.file);bytes[40]^=1;fs.writeFileSync(result.file,bytes);
  await assert.rejects(service.preview(result.file,'a strong backup password'),/damaged backup/);
  assert.equal(fs.existsSync(data+'.profile-pending'),false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('vault credentials are re-encrypted for the destination key',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'wb-profile-vault-')),data=path.join(root,'data');
 fs.mkdirSync(data);fs.writeFileSync(path.join(data,'workspace.json'),'{"projects":[],"sessions":[]}');
 const original=process.env.WORKBENCH_VAULT_KEY,first=randomBytes(32),second=randomBytes(32),iv=randomBytes(12);
 try{
  process.env.WORKBENCH_VAULT_KEY=first.toString('base64');
  const cipher=createCipheriv('aes-256-gcm',first,iv);
  const ciphertext=Buffer.concat([cipher.update('private-api-key'),cipher.final()]);
  fs.writeFileSync(path.join(data,'pi-providers.enc'),Buffer.concat([iv,ciphertext,cipher.getAuthTag()]));
  const service=createProfileBackup(data),backup=await service.exportFile('a strong backup password',{},[]);
  process.env.WORKBENCH_VAULT_KEY=second.toString('base64');
  const preview=await service.preview(backup.file,'a strong backup password');service.commit(preview.token);
  applyPendingProfileRestore(data);
  const bytes=fs.readFileSync(path.join(data,'pi-providers.enc'));
  const decipher=createDecipheriv('aes-256-gcm',second,bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(-16));
  assert.equal(Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]).toString(),'private-api-key');
 }finally{
  if(original===undefined)delete process.env.WORKBENCH_VAULT_KEY;else process.env.WORKBENCH_VAULT_KEY=original;
  fs.rmSync(root,{recursive:true,force:true});
 }
});
