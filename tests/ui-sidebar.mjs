import {chromium} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-sidebar-'));
let browser,server;
try{
 const projects=[{id:'p',name:'Pinned project',pinned:true},{id:'q',name:'Other project'},{id:'self',name:'Workbench interface',kind:'self'}]
  .map(p=>{const folder=path.join(dir,p.id);fs.mkdirSync(folder);return {...p,path:folder};});
 const sessions=projects.flatMap(p=>Array.from({length:p.id==='p'?12:2},(_,i)=>({
  id:p.id+'-'+i,projectId:p.id,title:p.name+' session '+i,agent:'pi',status:'completed',messages:[],created:new Date().toISOString(),updated:new Date().toISOString()
 })));
 fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify({projects,sessions,schedules:[],tabs:[],settings:{},connections:[]}));
 process.env.WORKBENCH_DATA=dir;
 const {startServer}=await import('../server/index.mjs');
 server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
 const binary=process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':chromium.executablePath());
 browser=await chromium.launch({executablePath:binary,headless:true});
 const page=await browser.newPage(),base='http://127.0.0.1:'+server.address().port;
 await page.goto(base);await page.locator('#startup-splash').waitFor({state:'hidden'});
 for(const id of ['pinned','projects','recent'])assert.equal(await page.locator('[aria-controls="sidebar-'+id+'"]').getAttribute('aria-expanded'),'false');
 await page.getByRole('button',{name:'Pinned',exact:true}).click();
 const pinned=page.locator('#sidebar-pinned');
 await pinned.getByRole('button',{name:'Pinned project',exact:true}).click();
 assert.equal(await pinned.locator('.side-session').count(),12);
 await page.locator('[aria-controls="sidebar-projects"]').click();
 await page.locator('#sidebar-projects').getByRole('button',{name:'Pin Other project'}).click();
 await pinned.getByRole('button',{name:'Other project',exact:true}).click();
 assert.equal(await pinned.locator('.side-session').count(),14);
 assert.equal(await page.getByText('Workbench interface',{exact:true}).count(),0);
 await page.reload();await page.locator('#startup-splash').waitFor({state:'hidden'});
 assert.equal(await page.getByRole('button',{name:'Pinned',exact:true}).getAttribute('aria-expanded'),'false');
 await page.locator('.side-footer').getByRole('button',{name:'Self edit',exact:true}).click();
 await page.getByRole('heading',{name:'Self edit',exact:true}).waitFor();
 await page.getByRole('button',{name:'Enable & edit',exact:true}).click();
 await page.locator('.self-session-notice').waitFor();
 assert.equal(await page.getByRole('button',{name:'Project',exact:true}).innerText(),'Workbench interface');
 await page.locator('.side-footer').getByRole('button',{name:'Self edit',exact:true}).click();
 await page.getByRole('button',{name:'Edit with agent',exact:true}).waitFor();
 await page.goto(base+'/standalone/');await page.locator('#startup-splash').waitFor({state:'hidden'});
 await page.evaluate(()=>{
  localStorage.setItem('wb-standalone-projects',JSON.stringify([{id:'p',name:'Mobile project',pinned:true}]));
  localStorage.setItem('wb-standalone-chats',JSON.stringify([{id:'c',projectId:'p',title:'Mobile chat',messages:[]}]));
 });
 await page.reload();await page.locator('#startup-splash').waitFor({state:'hidden'});
 const sidebar=page.getByLabel('Chat sidebar');
 assert.equal(await sidebar.getByRole('button',{name:'Pinned',exact:true}).getAttribute('aria-expanded'),'false');
 await sidebar.getByRole('button',{name:'Pinned',exact:true}).click();
 await sidebar.getByRole('button',{name:'Expand Mobile project'}).click();
 await sidebar.getByRole('button',{name:'Mobile chat'}).click();
 assert.equal(await page.getByText('Mobile chat',{exact:true}).count()>0,true);
 console.log('Desktop and standalone sidebar smoke tests passed.');
}finally{
 await browser?.close();
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
