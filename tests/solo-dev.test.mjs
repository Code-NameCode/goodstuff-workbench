import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createSoloDev} from '../server/solo-dev.mjs';
import {invoicePdf} from '../server/solo-dev-invoice-pdf.mjs';
import sharp from 'sharp';

function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-solo-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const service=createSoloDev(dir);
 const change=(action,input={})=>service.mutate(action,{...input,revision:service.read().revision});
 return {dir,service,change};
}

test('hosting links remain scoped to clients and logo snapshots survive replacement',async t=>{
 const {service,change}=setup(t);
 change('toggle',{enabled:true});
 const client=change('clients',{name:'Client',email:'client@example.com'}).clients[0];
 const other=change('clients',{name:'Other'}).clients[1];
 const site=change('sites',{clientId:client.id,name:'Site',type:'website',dashboardUrl:'https://panel.example.com'}).sites[0];
 change('domains',{clientId:client.id,siteId:site.id,domain:'Example.com'});
 assert.throws(()=>change('domains',{clientId:other.id,siteId:site.id,domain:'other.example.com'}));
 assert.throws(()=>change('domains',{clientId:client.id,domain:'example.com'}));
 const png=await sharp({create:{width:80,height:40,channels:3,background:'blue'}}).png().toBuffer();
 const logoId=await service.storeLogo(png.toString('base64'));
 change('company',{name:'Studio',email:'studio@example.com',logoId});
 const invoice=change('invoices',{clientId:client.id,currency:'USD',issueDate:'2026-12-29',dueDate:'2027-01-29',lines:[{description:'Work',quantity:1,unit:100}],operation:'issue'}).invoices[0];
 change('company',{name:'Studio',email:'studio@example.com',removeLogo:true});
 assert.equal(service.read().invoices[0].seller.logoId,logoId);
 assert.ok(invoicePdf(invoice,service.logoBytes(logoId)).includes(Buffer.from('/Subtype /Image')));
 await assert.rejects(service.storeLogo(Buffer.from('invalid').toString('base64')));
});
test('channel persists and retains records across disable and restart',t=>{
 const {dir,service,change}=setup(t);
 assert.equal(service.read().enabled,false);
 assert.throws(()=>change('clients',{name:'Client'}));
 change('toggle',{enabled:true});
 change('company',{name:'Studio',email:'hello@example.com',website:'https://example.com'});
 change('clients',{name:'Client',email:'client@example.com'});
 change('toggle',{enabled:false});
 const restored=createSoloDev(dir);
 assert.equal(restored.read().clients.length,1);
 assert.equal(restored.read().company.name,'Studio');
 assert.throws(()=>service.mutate('toggle',{enabled:true,revision:0}),{status:409});
 change('toggle',{enabled:true});
 assert.equal(service.read().clients[0].name,'Client');
});
test('issuing snapshots billing data, numbers once, exports PDF and tracks payment',t=>{
 const {service,change}=setup(t);
 change('toggle',{enabled:true});
 change('company',{name:'Studio',email:'hello@example.com'});
 const client=change('clients',{name:'Client',email:'client@example.com'}).clients[0];
 const input={clientId:client.id,currency:'USD',issueDate:'2026-12-29',dueDate:'2027-01-29',lines:[{description:'Development',quantity:1.5,unit:10000}]};
 const draft=change('invoices',input).invoices[0];
 const issued=change('invoices',{...input,id:draft.id,operation:'issue'}).invoices[0];
 assert.equal(issued.total,15000);
 assert.equal(issued.number,'INV-00001');
 assert.throws(()=>change('invoices',{...input,id:draft.id,operation:'issue'}));
 change('company',{name:'Changed',email:'other@example.com'});
 assert.equal(service.read().invoices[0].seller.name,'Studio');
 const pdf=invoicePdf(issued);
 assert.equal(pdf.subarray(0,8).toString(),'%PDF-1.7');
 assert.ok(pdf.subarray(-5).toString()==='%%EOF');
 assert.equal(change('invoices',{id:draft.id,operation:'paid'}).invoices[0].status,'paid');
});
test('rejects unsafe links and preserves records on invalid writes',t=>{
 const {service,change}=setup(t);
 change('toggle',{enabled:true});
 assert.throws(()=>change('repos',{name:'Bad',repository:'javascript:alert(1)'}));
 assert.equal(service.read().repos.length,0);
 const repo=change('repos',{name:'Repo',repository:'https://github.com/example/repo'}).repos[0];
 change('repos',{id:repo.id,operation:'delete'});
 assert.equal(service.read().repos.length,0);
});
test('host routes enforce channel and pairing access',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-solo-api-'));
 process.env.WORKBENCH_DATA=dir;
 const {startServer}=await import('./work-server-fixture.mjs');
 const server=startServer(0);
 await new Promise(resolve=>server.once('listening',resolve));
 const port=server.address().port,local='127.0.0.1:'+port,remote='phone.example.ts.net:8443';
 function request(route,{host=local,cookie='',body}={}){
  return new Promise((resolve,reject)=>{
   const req=http.request({hostname:'127.0.0.1',port,path:route,method:body?'POST':'GET',headers:{
    Host:host,...(cookie?{Cookie:cookie}:{}),...(body?{Origin:'http://'+host,'Content-Type':'application/json'}:{})
   }},res=>{
    const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>{
     const bytes=Buffer.concat(chunks);
     resolve({status:res.statusCode,bytes,cookie:res.headers['set-cookie']?.[0]?.split(';')[0],json:()=>JSON.parse(bytes.toString())});
    });
   });req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
  });
 }
 try{
  assert.equal((await request('/api/solo-dev')).status,403);
  const enabled=await request('/api/solo-dev',{body:{action:'toggle',enabled:true,revision:0}});
  assert.equal(enabled.status,200);
  assert.equal((await request('/api/solo-dev',{host:remote})).status,403);
  const pair=await request('/api/mobile/pair/start',{body:{}});
  const claim=await request('/api/mobile/pair/claim',{host:remote,body:{code:pair.json().code,name:'Phone'}});
  assert.equal(claim.status,200);
  assert.equal((await request('/api/solo-dev',{host:remote,cookie:claim.cookie})).status,200);
  await request('/api/mobile/revoke',{body:{id:claim.json().id}});
  assert.equal((await request('/api/solo-dev',{host:remote,cookie:claim.cookie})).status,403);
 }finally{
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
