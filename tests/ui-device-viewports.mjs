import {_electron as electron} from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-viewports-'));
const project=path.join(dir,'project');fs.mkdirSync(project);
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>Viewport fixture</h1></body></html>';
fs.writeFileSync(path.join(project,'index.html'),html);
const fixture=http.createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html);});
await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+fixture.address().port+'/';
let app;
try{
 const packaged=process.env.WB_TEST_PACKAGED==='1';
 const executablePath=path.resolve(packaged?'release/win-unpacked/Goodstuff-Work.exe':'node_modules/electron/dist/electron.exe');
 app=await electron.launch({executablePath,args:[...(packaged?[]:[process.cwd()]),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 const p=await page.evaluate(async folder=>{
  const r=await fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Viewport fixture',path:folder})});
  return r.json();
 },project);
 assert(p.id);
 await page.getByRole('button',{name:'Viewport fixture',exact:true}).first().waitFor({timeout:15000});
 await page.getByRole('button',{name:'Viewport fixture',exact:true}).first().click();
 await page.getByRole('button',{name:'Open workspace panel'}).click();
 await page.getByRole('button',{name:'Add panel',exact:true}).click();
 await page.locator('.dropdown button').filter({hasText:'Browser'}).click();
 await page.getByRole('textbox',{name:'Browser address'}).fill(url);
 await page.getByRole('button',{name:'Navigate',exact:true}).click();
 async function nativeWidth(){
  return app.evaluate(({webContents},target)=>{
   const contents=webContents.getAllWebContents().find(c=>c.getURL()===target);
   return contents?contents.executeJavaScript('({width:innerWidth, height:innerHeight})'):null;
  },url);
 }
 async function waitWidth(width,height){
  for(let i=0;i<50;i++){const size=await nativeWidth();if(size?.width===width&&size?.height===height)return;await page.waitForTimeout(100);}
  throw Error('Expected native width '+width+', got '+JSON.stringify(await nativeWidth()));
 }
 const browser=page.locator('.browser-panel');
 await browser.getByRole('button',{name:'Mobile',exact:true}).click();await waitWidth(390,844);
 await browser.getByRole('button',{name:'Tablet',exact:true}).click();await waitWidth(768,1024);
 await browser.getByRole('button',{name:'Desktop',exact:true}).click();
 await waitWidth(1280,800);
 await page.getByRole('button',{name:'Add panel',exact:true}).click();
 await page.locator('.dropdown button').filter({hasText:'Artifacts'}).click();
 await page.locator('.artifact-row').filter({hasText:'index.html'}).click();
 const artifacts=page.locator('.artifact-preview');
 await artifacts.getByRole('button',{name:'Mobile',exact:true}).click();
 const frame=page.frameLocator('iframe[title="index.html"]');
 await frame.getByText('Viewport fixture').waitFor();
 assert.equal(await frame.locator('html').evaluate(el=>el.ownerDocument.defaultView.innerWidth),390);
 assert.equal(await frame.locator('html').evaluate(el=>el.ownerDocument.defaultView.innerHeight),844);
 await artifacts.getByRole('button',{name:'Tablet',exact:true}).click();
 assert.equal(await frame.locator('html').evaluate(el=>el.ownerDocument.defaultView.innerWidth),768);
 await artifacts.getByRole('button',{name:'Full screen'}).click();
 await artifacts.getByRole('button',{name:'Desktop',exact:true}).click();
 assert.equal(await frame.locator('html').evaluate(el=>el.ownerDocument.defaultView.innerWidth),1280);
 await artifacts.getByRole('button',{name:'Exit full screen'}).click();
 console.log('Browser and artifact device viewports passed.');
}finally{await app?.close();fixture.closeAllConnections();await new Promise(resolve=>fixture.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
