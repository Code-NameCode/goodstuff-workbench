import {chromium} from 'playwright-core';
import {PNG} from 'pngjs';
import jsQR from 'jsqr';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-pair-ui-'));
process.env.WORKBENCH_DATA=dir;
process.env.WORKBENCH_HOST='127.0.0.1';
delete process.env.WORKBENCH_TOKEN;
const {startServer}=await import('../server/index.mjs');
const server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
const port=server.address().port,remoteHost='computer.example.ts.net:8443';
let browser;
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage();
 await page.addInitScript(()=>{window.workbenchDesktop={mobileUrl:async()=> 'https://computer.example.ts.net:8443/'};});
 await page.goto('http://127.0.0.1:'+port);
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click(); await page.getByRole('button',{name:'Pair a phone'}).click();
 await page.getByRole('button',{name:'Show pairing QR code'}).click();
 const image=await page.getByRole('img',{name:'QR code to pair this phone'}).getAttribute('src');
 const png=PNG.sync.read(Buffer.from(image.split(',')[1],'base64'));
 const link=jsQR(new Uint8ClampedArray(png.data),png.width,png.height)?.data;
 assert.match(link,/^https:\/\/computer\.example\.ts\.net:8443\/#pair=[A-Za-z0-9_-]{43}$/);
 const code=new URL(link).hash.slice(6);
 const claim=await new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:'/api/mobile/pair/claim',method:'POST',headers:{Host:remoteHost,Origin:'https://'+remoteHost,'Content-Type':'application/json'}},res=>{let body='';res.on('data',part=>body+=part);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(body)}));});req.on('error',reject);req.end(JSON.stringify({code,name:'Phone A'}));
 });
 assert.equal(claim.status,200);
 await page.getByRole('button',{name:'Refresh devices'}).click();
 await page.getByText('Phone A').waitFor();
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Disconnect'}).click();
 await page.getByText('No phones paired yet.').waitFor();
}finally{
 await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 if(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep))fs.rmSync(dir,{recursive:true,force:true});
}
