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
 await context.route('https://api.github.com/**',async route=>{
  const url=route.request().url();
  const repo={full_name:'owner/project',html_url:'https://github.com/owner/project',description:'Example'};
  const data=url.endsWith('/user')?{login:'owner'}:url.includes('/user/repos?')?[repo]:url.endsWith('/readme')?{content:btoa('# Hello')}:url.includes('/issues?')||url.includes('/pulls?')?[]:repo;
  await route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'Connectors',exact:true}).click();
 await page.getByLabel('Passphrase').fill('fixture-passphrase-123');
 await page.getByRole('button',{name:'Enable encrypted storage'}).click();
 await page.getByText('Connections are encrypted on this device.').waitFor();
 await page.getByLabel('GitHub personal access token').fill('test-token');
 await page.getByRole('button',{name:'Connect GitHub'}).click();
 await page.getByText('GitHub connected.',{exact:false}).waitFor();
 await page.getByRole('button',{name:'Search GitHub'}).click();
 await page.getByRole('button',{name:'owner/project'}).click();
 await page.getByText('Hello',{exact:false}).first().waitFor();
 assert.ok(!(await page.evaluate(()=>localStorage.getItem('wb-standalone-connections'))).includes('test-token'));
 await page.reload();
 await page.getByRole('button',{name:'Connectors',exact:true}).click();
 await page.getByLabel('Passphrase').fill('fixture-passphrase-123');
 await page.getByRole('button',{name:'Unlock connections'}).click();
 await page.getByText('GitHub connected.',{exact:false}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('Standalone mobile GitHub connector and encrypted persistence passed.');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
