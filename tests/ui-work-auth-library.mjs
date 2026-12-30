import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'work-auth-library-'));
process.env.WORKBENCH_DATA=dir;
let server;
let browser;
try{
 const {startServer}=await import('./work-server-fixture.mjs');
 server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const content='---\ncolors:\n  light:\n    background: "#ffffff"\n    text: "#222222"\n    surface: "#222222"\n    primary: "#aaffaa"\n---\n# Design\nReadable source.';
 for(let i=0;i<60;i++){
  const response=await fetch(base+'/api/library',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({kind:'designs',title:'Design '+String(i).padStart(2,'0'),content,tags:[]})});
  assert.equal(response.status,201);
 }
 const executablePath=process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':chromium.executablePath());
 browser=await chromium.launch({executablePath,headless:true});
 const page=await browser.newPage({viewport:{width:1100,height:750}});
 await page.addInitScript(()=>localStorage.setItem('goodstuff-work-auth-v1',JSON.stringify({
  access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600
 })));
 await page.route('https://diwtjaovzjvwsytgtgna.supabase.co/**',route=>route.fulfill({
  status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify({allowed:true,administrator:false})
 }));
 await page.goto(base);
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click(); const nav=page.getByRole('navigation',{name:'Workspace tools'});
 await nav.getByRole('button',{name:'Library',exact:true}).click();
 await page.getByRole('navigation',{name:'Library sections'}).getByRole('button',{name:'Designs.md'}).click();
 const list=page.locator('.library-items');
 await list.locator('button').first().waitFor();
 const size=await list.evaluate(el=>({scroll:el.scrollHeight,height:el.clientHeight,row:el.querySelector('button').getBoundingClientRect().height}));
 assert(size.scroll>size.height);assert(size.row>=40);
 await list.locator('button').last().click();
 const frame=page.frameLocator('iframe[title="Design sample preview"]');
 await frame.getByText('Make something useful.').waitFor();
 const colors=await frame.locator('article').first().evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el).color,padding:getComputedStyle(el).padding}));
 assert.equal(colors.bg,'rgb(34, 34, 34)');assert.equal(colors.fg,'rgb(255, 255, 255)');assert.equal(colors.padding,'18px');
 await page.getByPlaceholder('Search this section').fill('Design 59');
 assert.equal(await list.locator('button').count(),1);
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('dialog').waitFor();
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await list.locator('button').first().click();
 await page.getByRole('dialog').waitFor();
 await page.getByRole('button',{name:'Close',exact:true}).click();
 console.log('Library scrolling, search, preview contrast and mobile modal passed.');
}finally{
 await browser?.close();
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 fs.rmSync(dir,{recursive:true,force:true});
}
