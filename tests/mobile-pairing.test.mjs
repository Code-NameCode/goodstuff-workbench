import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {WebSocket} from 'ws';
import QRCode from 'qrcode';
import jsQR from 'jsqr';

test('the pairing link survives QR encode and scan',()=>{
 const link='https://computer.example.ts.net:8443/#pair='+('a'.repeat(43));
 const qr=QRCode.create(link,{errorCorrectionLevel:'M'}),scale=6,margin=4,width=(qr.modules.size+margin*2)*scale;
 const pixels=new Uint8ClampedArray(width*width*4);
 for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  const mx=Math.floor(x/scale)-margin,my=Math.floor(y/scale)-margin;
  const dark=mx>=0&&my>=0&&mx<qr.modules.size&&my<qr.modules.size&&qr.modules.get(mx,my);
  const offset=(y*width+x)*4,value=dark?0:255;
  pixels[offset]=value;pixels[offset+1]=value;pixels[offset+2]=value;pixels[offset+3]=255;
 }
 assert.equal(jsQR(pixels,width,width)?.data,link);
});

test('phones pair once, share desktop projects, and can be revoked separately',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-mobile-pair-'));
 process.env.WORKBENCH_DATA=dir;
 process.env.WORKBENCH_HOST='127.0.0.1';
 process.env.WORKBENCH_TOKEN='a'.repeat(64);
 const {startServer}=await import('./work-server-fixture.mjs');
 const server=startServer(0);
 await new Promise(resolve=>server.once('listening',resolve));
 const port=server.address().port;
 const sockets=[];
 function connect(host,cookie=''){
  return new Promise((resolve,reject)=>{const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws',{headers:{Host:host,...(cookie?{Cookie:cookie}:{})}});sockets.push(ws);ws.once('open',()=>resolve(ws));ws.once('error',reject);});
 }
 function request(route,method='GET',data,host='127.0.0.1:'+port,cookie=''){
  return new Promise((resolve,reject)=>{
   const payload=data?JSON.stringify(data):'';
   const req=http.request({hostname:'127.0.0.1',port,path:route,method,headers:{Host:host,...(method!=='GET'?{'Content-Type':'application/json',Origin:'http://'+host}:{}),...(cookie?{Cookie:cookie}:{})}},res=>{
    let text='';res.on('data',part=>text+=part);res.on('end',()=>resolve({status:res.statusCode,data:text?JSON.parse(text):{},cookie:res.headers['set-cookie']?.[0]?.split(';')[0]}));
   });req.on('error',reject);req.end(payload);
  });
 }
 try{
  const first=await request('/api/mobile/pair/start','POST',{});
  assert.equal(first.status,200);
  const remoteHost='computer.example.ts.net:8443';
  const claimed=await request('/api/mobile/pair/claim','POST',{code:first.data.code,name:'Phone A'},remoteHost);
  assert.equal(claimed.status,200);
  assert.equal((await request('/api/mobile/pair/claim','POST',{code:first.data.code},remoteHost)).status,400);
  assert.equal((await request('/api/state','GET',null,remoteHost,claimed.cookie)).status,200);
  const desktopSocket=await connect('127.0.0.1:'+port);
  const phoneSocket=await connect(remoteHost,claimed.cookie);
  const desktopUpdate=new Promise(resolve=>desktopSocket.once('message',message=>resolve(JSON.parse(message))));
  const phoneUpdate=new Promise(resolve=>phoneSocket.once('message',message=>resolve(JSON.parse(message))));
  const project=await request('/api/projects','POST',{name:'From phone',source:'new'},remoteHost,claimed.cookie);
  assert.equal(project.status,201);
  assert.equal((await desktopUpdate).type,'state');
  assert.equal((await phoneUpdate).type,'state');
  assert.equal((await request('/api/state')).data.projects[0].name,'From phone');
  assert.equal((await request('/api/settings/reference-files')).data.limitMB,5);
  assert.equal((await request('/api/settings/reference-files','POST',{limitMB:7},remoteHost,claimed.cookie)).status,200);
  assert.equal((await request('/api/settings/reference-files')).data.limitMB,7);
  assert.notEqual((await request('/api/settings/reference-files','POST',{limitMB:21})).status,200);
  assert.equal((await request('/api/settings/reference-files')).data.limitMB,7);
  const second=await request('/api/mobile/pair/start','POST',{});
  const phoneB=await request('/api/mobile/pair/claim','POST',{code:second.data.code,name:'Phone B'},remoteHost);
  assert.equal(phoneB.status,200);
  assert.equal((await request('/api/mobile/devices')).data.devices.length,2);
  assert.equal((await request('/api/mobile/revoke','POST',{id:claimed.data.id})).status,200);
  assert.equal((await request('/api/state','GET',null,remoteHost,claimed.cookie)).status,403);
  assert.equal((await request('/api/state','GET',null,remoteHost,phoneB.cookie)).status,200);
 }finally{
  for(const socket of sockets)socket.terminate();
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  if(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep))fs.rmSync(dir,{recursive:true,force:true});
 }
});
