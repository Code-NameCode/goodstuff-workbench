import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import security from '../desktop/update-security.cjs';
import updates from '../desktop/updates.cjs';

const keys=generateKeyPairSync('ed25519');
const config={url:'https://updates.example.test/stable.json',publicKey:keys.publicKey.export({format:'pem',type:'spki'})};
const bytes=Buffer.from('test installer contents');
const details={version:'0.5.7',url:'Goodstuff-Work-0.5.7.exe',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
function envelope(data=details){const payload=Buffer.from(JSON.stringify(data));return {payload:payload.toString('base64'),signature:sign(null,payload,keys.privateKey).toString('base64')};}

test('only signed, same-origin HTTPS releases and newer versions are accepted',()=>{
 assert.equal(security.verifyManifest(envelope(),config).url,'https://updates.example.test/Goodstuff-Work-0.5.7.exe');
 assert.equal(security.newerVersion('0.5.10','0.5.9'),true);
 assert.equal(security.newerVersion('0.5.6','0.5.6'),false);
 assert.throws(()=>security.verifyManifest({...envelope(),payload:envelope({...details,version:'9.0.0'}).payload},config),/signature/);
 for(const url of ['http://updates.example.test/a.exe','https://evil.example/a.exe','https://updates.example.test/a.exe?x=1'])assert.throws(()=>security.verifyManifest(envelope({...details,url}),config));
 assert.throws(()=>security.verifyManifest(envelope({...details,size:2**31}),config));
 assert.throws(()=>security.newerVersion('0.5.7-beta','0.5.6'));
});

test('download, cache, recheck and install require matching signed bytes',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'goodstuff-update-test-'));
 const requests=[];
 const fetcher=async url=>{requests.push(url);return url===config.url?Response.json(envelope()):new Response(bytes);};
 const service=updates.createUpdates({config,version:'0.5.6',directory,fetcher});
 try{
  assert.equal((await service.check()).status,'downloaded');
  assert.equal(requests.length,2);
  const file=await service.installFile();assert.deepEqual(await readFile(file),bytes);
  assert.equal((await service.check()).status,'downloaded');assert.equal(requests.length,3);
  await writeFile(file,'tampered');await assert.rejects(service.installFile(),/integrity/);
  assert.equal((await service.check()).status,'downloaded');assert.deepEqual(await readFile(file),bytes);
 }finally{service.stop();await rm(directory,{recursive:true,force:true});}
});

test('bad downloads, bad signatures and older releases never become installable',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'goodstuff-update-test-'));
 try{
  for(const [manifest,body,status] of [[envelope(),Buffer.from('wrong'),'error'],[{...envelope(),signature:'AAAA'},bytes,'error'],[envelope({...details,version:'0.5.5'}),bytes,'current']]){
   const service=updates.createUpdates({config,version:'0.5.6',directory,fetcher:async url=>url===config.url?Response.json(manifest):new Response(body)});
   assert.equal((await service.check()).status,status);await assert.rejects(service.installFile());service.stop();
  }
  const unavailable=updates.createUpdates({config:{url:'',publicKey:''},version:'0.5.6',directory});
  assert.equal((await unavailable.check()).status,'unavailable');await assert.rejects(unavailable.installFile());
 }finally{await rm(directory,{recursive:true,force:true});}
});
