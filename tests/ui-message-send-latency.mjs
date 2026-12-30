import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-send-latency-'));
process.env.WORKBENCH_DATA=dir;
process.env.WORKBENCH_VAULT_KEY=Buffer.alloc(32,1).toString('base64');
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify({
 projects:[],sessions:[],schedules:[],tabs:[],settings:{},connections:[]
}));
const {startServer,authenticateWorkPage}=await import('./work-server-fixture.mjs');
const server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:360,height:800},hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 15) GoodstuffAndroid'});
 await authenticateWorkPage(page);
 await page.goto('http://127.0.0.1:'+server.address().port);
 const composer=page.getByRole('textbox',{name:'Message'});
 await composer.waitFor();
 let release,received;
 const arrived=new Promise(resolve=>{received=resolve;});
 const held=new Promise(resolve=>{release=resolve;});
 await page.route('**/api/sessions',async route=>{
  if(route.request().method()!=='POST'){await route.continue();return;}
  received();await held;
  await route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({error:'Simulated failure'})});
 });
 await composer.fill('Message visible before the server responds');
 await page.getByRole('button',{name:'Send message'}).click();
 await arrived;
 await page.getByText('Message visible before the server responds',{exact:true}).waitFor({timeout:3000});
 assert.equal(await composer.inputValue(),'');
 release();
 await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Message"]')?.value==='Message visible before the server responds');
 console.log('Mobile sends appear before the server responds and drafts recover on failure.');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
 fs.rmSync(dir,{recursive:true,force:true});
}
