import {chromium} from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve('dist/standalone');
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}
 const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 let calls=0;
 await context.route('https://opencode.ai/inference/go/v1/models',async route=>{
  calls++;await route.fulfill({json:{data:[{id:'go-model-one',type:'chat'},{id:'go-model-two',type:'chat'},{id:'embedding',type:'embedding'}]},headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'Providers',exact:true}).first().click();
 await page.getByLabel('Passphrase').fill('fixture-passphrase-123');
 await page.getByRole('button',{name:'Enable encrypted storage'}).click();
 await page.getByText('Connections are encrypted on this device.').waitFor();
 await page.getByLabel('Provider',{exact:true}).selectOption('opencode-go');
 await page.getByLabel('Available models').waitFor({timeout:15000});
 assert.ok(calls>0);
 assert.equal(await page.getByLabel('Available models').getByRole('checkbox').count(),2);
 await page.getByRole('button',{name:'Use all models'}).click();
 await page.getByLabel('API key').fill('fixture-key');
 await page.getByRole('button',{name:'Save connection'}).click();
 await page.getByRole('button',{name:'Open menu'}).click();
 await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name:'Chat',exact:true}).click();
 await page.getByLabel('Active provider').selectOption({label:'OpenCode Go · go-model-two'});
 await page.getByRole('button',{name:'Favorite current model'}).click();
 assert.equal(await page.getByRole('button',{name:'Favorites',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(await page.getByLabel('Active provider').locator('option').count(),1);
 await page.getByRole('button',{name:'All models',exact:true}).click();
 assert.equal(await page.getByLabel('Active provider').locator('option').count(),2);
 await page.reload();
 await page.getByRole('button',{name:'Unlock connections'}).click();
 await page.getByLabel('Passphrase').fill('fixture-passphrase-123');
 await page.getByRole('button',{name:'Unlock connections'}).click();
 await page.getByText('2 model(s) · API key').waitFor();
 await page.getByRole('button',{name:'Open menu'}).click();
 await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name:'Chat',exact:true}).click();
 await page.getByRole('button',{name:'All models',exact:true}).click();
 assert.equal(await page.getByLabel('Active provider').locator('option').count(),2);
 console.log('Standalone mobile OpenCode Go automatic discovery passed.');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
