import {chromium} from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve('dist/standalone');
let requests=0;
const server=http.createServer(async(req,res)=>{
 if(req.url==='/v1/chat/completions'){
  let body='';for await(const part of req)body+=part;
  const data=JSON.parse(body);requests++;
  if(requests===2)assert(JSON.stringify(data.messages).includes('First prompt'));
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const send=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',created:1,model:'fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n');
  send({role:'assistant',content:'A long reply.\n\n'.repeat(55)});send({},'stop');res.end('data: [DONE]\n\n');return;
 }
 const file=path.join(root,decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}
 const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.getByRole('button',{name:'Appearance'}).click();
 await page.getByRole('button',{name:'Create custom theme'}).click();
 await page.getByLabel('Theme name').fill('Mobile theme');
 await page.getByLabel('Background color hex').fill('#182638');
 await page.getByRole('button',{name:'Save and apply'}).click();
 await page.reload();
 assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--bg')),'#182638');
 await page.getByRole('button',{name:'Appearance'}).click();
 await page.getByRole('button',{name:/Midnight/}).click();
 await page.getByRole('button',{name:'Back to chat'}).click();
 await page.getByRole('button',{name:'Providers',exact:true}).first().click();
 await page.getByLabel('Passphrase').fill('fixture-passphrase-123');
 await page.getByRole('button',{name:'Enable encrypted storage'}).click();
 await page.getByText('Connections are encrypted on this device.').waitFor();
 await page.getByLabel('Provider',{exact:true}).selectOption('custom');
 await page.getByLabel('Connection name').fill('Fixture');
 await page.getByLabel('API base URL').fill(base+'/v1');
 await page.getByLabel('Default model ID',{exact:true}).fill('fixture');
 await page.getByRole('button',{name:'Save connection'}).click();
 await page.getByRole('button',{name:'Back to chat'}).click();
 const input=page.locator('textarea').last();
 await input.fill('First prompt');await page.getByRole('button',{name:'Send message'}).click();
 try{await page.getByText('A long reply.',{exact:false}).first().waitFor({timeout:12000});}
 catch(error){console.error('Page:',await page.locator('body').innerText(),'Errors:',errors,'Requests:',requests);throw error;}
 assert.equal(await page.locator('article.assistant .message-toggle').count(),0);
 await input.fill('Second prompt');await page.getByRole('button',{name:'Send message'}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.messages article.assistant').length===2,{timeout:30000});
 assert.equal(requests,2);assert.deepEqual(errors,[]);
 console.log('Standalone Pi streaming, context and message clamping passed.');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
