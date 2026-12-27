import {chromium} from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve('dist/standalone');
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
 fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 for(const width of [320,390,600]){
  const page=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36 GoodstuffAndroid'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{window.GoodstuffDevice={connect(url){window.connectedDesktopUrl=url;}};});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.getByRole('button',{name:'Open menu'}).click();
  await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name:'Connect desktop'}).click();
  await page.getByRole('textbox',{name:'Pairing link (manual fallback)'}).fill('https://example.tailnet.ts.net:8443/#pair='+('a'.repeat(43)));
  await page.getByRole('button',{name:'Pair with link'}).click();
  assert.equal(await page.evaluate(()=>window.connectedDesktopUrl),'https://example.tailnet.ts.net:8443/#pair='+('a'.repeat(43)));
  await page.getByRole('button',{name:'Open menu'}).click();
  await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name:'Chat',exact:true}).click();
  for(const name of ['Providers','Connectors','Skills','Appearance']){
   await page.getByRole('button',{name:'Open menu'}).click();
   await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name,exact:true}).click();
   assert.equal(await page.getByRole('navigation',{name:'Workbench menu'}).count(),0);
   await page.locator('.settings-page').waitFor();
   await page.getByRole('button',{name:'Open menu'}).click();
   await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name:'Chat',exact:true}).click();
   await page.getByRole('textbox',{name:'Message'}).waitFor();
  }
  await page.getByRole('button',{name:'Open menu'}).click();
  await page.evaluate(()=>window.goodstuffBack());
  await page.getByRole('navigation',{name:'Workbench menu'}).waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Open chat sidebar'}).click();
  const sidebar=page.getByRole('complementary',{name:'Chat sidebar'});
  await sidebar.getByRole('button',{name:'Create project'}).click();
  await sidebar.getByRole('textbox',{name:'Project name'}).fill('Phone project');
  await sidebar.getByRole('button',{name:'Create',exact:true}).click();
  await page.getByRole('button',{name:'Open chat sidebar'}).click();
  await sidebar.getByRole('button',{name:/New chat in Phone project/}).click();
  await page.getByRole('button',{name:'Open workspace panel'}).click();
  const panel=page.getByRole('complementary',{name:'Workspace panel'});
  await panel.getByRole('tab',{name:'Responses'}).click();
  await panel.getByText('Responses from this chat appear here.').waitFor();
  await panel.getByRole('tab',{name:'Files'}).click();
  await panel.locator('input[type=file]').setInputFiles({name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('Mobile file content')});
  await panel.getByRole('button',{name:'Add to message'}).click();
  assert.match(await page.getByRole('textbox',{name:'Message'}).inputValue(),/Mobile file content/);
  await page.reload();
  await page.getByRole('button',{name:'Open chat sidebar'}).click();
  await sidebar.getByRole('button',{name:'Phone project',exact:true}).waitFor();
  await sidebar.getByRole('button',{name:'All chats'}).click();
  await page.getByRole('button',{name:'Open workspace panel'}).click();
  assert.equal(await panel.getByRole('button',{name:'notes.txt'}).count(),0);
  await panel.getByRole('button',{name:'Close workspace panel'}).click();
  await page.getByRole('button',{name:'Open chat sidebar'}).click();
  await sidebar.getByRole('button',{name:'Phone project',exact:true}).click();
  await page.getByRole('button',{name:'Open workspace panel'}).click();
  await panel.getByRole('button',{name:'notes.txt'}).waitFor();
  assert.equal(await page.getByRole('navigation',{name:'Workbench menu'}).count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const composer=await page.locator('.composer').boundingBox();
  assert.ok(composer&&composer.y+composer.height<=800,JSON.stringify(composer));
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('Mobile navigation and composer passed at 320, 390 and 600 pixels.');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
