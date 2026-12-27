import {chromium} from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve('dist/standalone');let stream,requests=0;
const send=(res,content,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',created:1,model:'fixture',choices:[{index:0,delta:{content},finish_reason}]})+'\n\n');
const lines=n=>Array.from({length:n},(_,i)=>'Line '+i+' of streamed text.\n\n').join('');
const server=http.createServer((req,res)=>{
 if(req.url==='/v1/chat/completions'){
  requests++;res.writeHead(200,{'Content-Type':'text/event-stream'});
  send(res,lines(45));
  if(requests===1){send(res,'','stop');res.end('data: [DONE]\n\n');}
  else stream=res;
  return;
 }
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}
 const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:900,height:750},serviceWorkers:'block'});
 const base='http://127.0.0.1:'+server.address().port;
 await page.goto(base);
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
 const input=page.getByLabel('Message',{exact:true});
 await input.fill('First prompt');await page.getByRole('button',{name:'Send message'}).click();
 await page.getByRole('button',{name:'Send message'}).waitFor();
 await input.fill('Second prompt');await page.getByRole('button',{name:'Send message'}).click();
 await page.getByRole('navigation',{name:'Chat navigation'}).waitFor();
 const bottom=()=>page.locator('.chat-history>.messages').evaluate(e=>e.scrollHeight-e.clientHeight-e.scrollTop);
 await page.waitForTimeout(1100);
 assert.ok(await bottom()<5,'stream should follow the bottom');
 const box=await page.locator('.chat-history>.messages').boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-800);
 await page.getByRole('button',{name:'Latest',exact:true}).waitFor();
 await page.waitForTimeout(200);
 const top=()=>page.locator('.chat-history>.messages').evaluate(e=>e.scrollTop);
 const before=await top();
 send(stream,lines(30));await page.waitForTimeout(900);
 assert.ok(Math.abs((await top())-before)<8,'scroll position should stay fixed when reading earlier text');
 await page.getByRole('button',{name:'Latest',exact:true}).click();
 assert.ok(await bottom()<5);
 send(stream,'','stop');stream.end('data: [DONE]\n\n');stream=null;
 await page.getByRole('button',{name:'Send message'}).waitFor();
 assert.equal(await page.locator('article.assistant .message-toggle').count(),0);
 assert.ok(await page.locator('time.message-time').count()>=4);
 console.log('Streaming follows output, pauses on scroll up, and resumes with Latest.');
}finally{stream?.end();await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
