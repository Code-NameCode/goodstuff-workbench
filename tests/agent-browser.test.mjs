import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {createAgentBrowser} from '../server/agent-browser.mjs';
import {browserProviderConfig} from '../server/browser-provider-config.mjs';

test('browser grants isolate tabs, restrict plan actions, and expire',async()=>{
 const events=[],calls=[];
 const browser={
  async navigate(id,url){calls.push([id,url]);return {url};},
  async inspect(id){return {url:'https://example.com',text:id};},
  async interact(id,action,selector,value){calls.push([id,action,selector,value]);return true;},
  async captureTab(){return 'cG5n';}
 };
 const service=createAgentBrowser(browser,(...args)=>events.push(args));
 const build=service.grant({sessionId:'a',projectId:'p',plan:false});
 const plan=service.grant({sessionId:'b',plan:true});
 const call=(grant,name,args={})=>service.handle(grant.token,{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});
 const nav=await call(build,'navigate',{url:'https://example.com/'});
 assert.equal(nav.result.isError,undefined);
 assert.equal(events[0][0],'browser.agent');
 assert.equal(events[0][1].sessionId,'a');
 assert.equal((await call(build,'navigate',{url:'file:///etc/passwd'})).result.isError,true);
 assert.equal((await call(plan,'click',{selector:'button'})).result.isError,true);
 assert.equal((await call(build,'screenshot')).result.content[0].type,'image');
 assert.equal(calls.length,1);
 build.close();
 await assert.rejects(()=>call(build,'inspect'),/expired/);
 plan.close();
});

test('provider browser command calls the scoped local browser',async()=>{
 const browser=createAgentBrowser({async navigate(_id,url){return {url};}},()=>{});
 const grant=browser.grant({sessionId:'test'});
 const server=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  try{
   const result=await browser.handle(String(req.headers.authorization).replace(/^Bearer /,''),JSON.parse(body));
   res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));
  }catch(error){res.writeHead(403);res.end(error.message);}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const config=browserProviderConfig('opencode','http://127.0.0.1:'+server.address().port,grant.token);
 try{
  const windows=process.platform==='win32';
  const child=spawn(windows?'cmd.exe':config.command,windows?['/d','/s','/c','""'+config.command+'" navigate https://example.com/"']:['navigate','https://example.com/'],{
   env:{...process.env,...config.env},windowsHide:true,windowsVerbatimArguments:windows
  });
  let output='',errors='';
  child.stdout.on('data',chunk=>output+=chunk);child.stderr.on('data',chunk=>errors+=chunk);
  const code=await new Promise((resolve,reject)=>{child.on('close',resolve);child.on('error',reject);});
  assert.equal(code,0,errors);assert.match(output,/https:\/\/example\.com/);
 }finally{config.close();grant.close();await new Promise(resolve=>server.close(resolve));}
});
