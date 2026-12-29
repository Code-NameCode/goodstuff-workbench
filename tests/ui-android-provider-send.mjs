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
 res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png'}[path.extname(file)]||'application/octet-stream'});
 fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},userAgent:'Mozilla/5.0 (Linux; Android 15) GoodstuffAndroid'});
 await page.addInitScript(()=>{
  window.nativeCalls=[];
  window.GoodstuffNetwork={request(id,url,method,headers,body){
   window.nativeCalls.push({url,method,headers,body});
   const models=JSON.stringify({data:[{id:'test-model',type:'chat'}]});
   const event='data: '+JSON.stringify({id:'test',object:'chat.completion.chunk',created:1,model:'test-model',choices:[{index:0,delta:{role:'assistant',content:'Hello from Android'},finish_reason:null}]})+'\n\ndata: '+JSON.stringify({id:'test',object:'chat.completion.chunk',created:1,model:'test-model',choices:[{index:0,delta:{},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n';
   const content=url.endsWith('/models')?models:event;
   const encoded=btoa(content);
   setTimeout(()=>window.goodstuffNativeResponse(id,200,url.endsWith('/models')?'application/json':'text/event-stream',encoded,null),0);
  }};
 });
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'Open menu'}).click();
 await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name:'Providers'}).click();
 await page.getByLabel('Passphrase').fill('fixture-passphrase-123');
 await page.getByRole('button',{name:'Enable encrypted storage'}).click();
 await page.locator('.provider-preset-card').filter({hasText:'OpenCode Go'}).click();
 await page.getByLabel('API key').fill('fixture-key');
 assert.equal((await page.evaluate(()=>window.nativeCalls)).length,0);
 await page.getByRole('button',{name:'Continue to models'}).click();
 await page.getByLabel('Available models').waitFor({timeout:15000});
 await page.getByLabel('Default model ID').fill('test-model');
 await page.getByRole('button',{name:'Save connection'}).click();
 await page.getByRole('button',{name:'Open menu'}).click();
 await page.getByRole('navigation',{name:'Workbench menu'}).getByRole('button',{name:'Chat'}).click();
 await page.getByRole('button',{name:'Choose model',exact:true}).click();
 await page.getByRole('dialog',{name:'Choose model',exact:true}).getByRole('button',{name:/test-model/}).first().click();
 await page.getByRole('textbox',{name:'Message'}).fill('Hi');
 await page.getByRole('button',{name:'Send message'}).click();
 try{await page.getByText('Hello from Android').waitFor({timeout:15000});}
 catch(error){console.log('PAGE',await page.locator('body').innerText(),'CALLS',await page.evaluate(()=>window.nativeCalls));throw error;}
 const calls=await page.evaluate(()=>window.nativeCalls);
 assert.ok(calls.some(call=>call.method==='POST'&&call.url.endsWith('/chat/completions')));
 assert.ok(calls.some(call=>call.method==='GET'&&call.url.endsWith('/models')));
 console.log('Android OpenCode Go model discovery and chat bridge passed.');
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
