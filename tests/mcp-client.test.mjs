import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {Type} from 'typebox';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {SSEServerTransport} from '@modelcontextprotocol/sdk/server/sse.js';
import {isInitializeRequest} from '@modelcontextprotocol/sdk/types.js';
import {createMcpManager} from '../server/mcp-client.mjs';
import {fixtureServer} from './fixtures/mcp-server.mjs';

const fixture=fileURLToPath(new URL('./fixtures/mcp-server.mjs',import.meta.url));
function setup(t,servers){
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'wb-mcp-'));
 fs.writeFileSync(path.join(data,'mcp.json'),JSON.stringify({mcpServers:servers}));
 const manager=createMcpManager({data});
 t.after(async()=>{await manager.close();fs.rmSync(data,{recursive:true,force:true,maxRetries:5,retryDelay:100});});
 return {manager,data};
}
test('stdio discovery, explicit permissions, redaction, resources, prompts and shutdown',async t=>{
 const {manager}=setup(t,{local:{command:process.execPath,args:[fixture],env:{MCP_FIXTURE_SECRET:'fixture-secret-123'}}});
 assert.equal(manager.status().servers[0].state,'disconnected');
 await assert.rejects(manager.callTool('local','echo',{message:'hi'}),/enabled/);
 await manager.connect('local',true);
 const server=manager.status().servers[0];
 assert.equal(server.state,'connected');assert(server.tools.some(t=>t.name==='echo'));
 assert(!JSON.stringify(manager.status()).includes('fixture-secret-123'));
 manager.selectTool('local','echo',true,false);
 await assert.rejects(manager.callTool('local','echo',{message:'hi'},{plan:true}),/not enabled/);
 await assert.rejects(manager.callTool('local','echo',{wrong:1}),/Invalid/);
 const result=await manager.callTool('local','echo',{message:'hi'});
 assert.match(result,/Untrusted MCP output/);assert.match(result,/\[redacted\]/);assert(!result.includes('fixture-secret-123'));
 assert.equal((await manager.piTools(Type,false)).length,1);
 assert.equal((await manager.piTools(Type,true)).length,0);
 manager.selectTool('local','echo',true,true);
 assert.equal((await manager.piTools(Type,true)).length,1);
 assert.match(await manager.readResource('local',server.resources[0].id),/Fixture resource/);
 await assert.rejects(manager.readResource('local','unknown'),/listed/);
 assert.match(await manager.getPrompt('local','greet',{name:'Ada'}),/Hello Ada/);
 await assert.rejects(manager.getPrompt('local','greet',{}),/Invalid/);
 manager.selectTool('local','pid',true,true);
 const pid=Number((await manager.callTool('local','pid',{})).split('\n').at(-1));
 assert(pid>0);
 await manager.disconnect('local');
 assert.equal(manager.status().servers[0].state,'disconnected');
 for(let i=0;i<30;i++){
  try{process.kill(pid,0);await new Promise(r=>setTimeout(r,100));}catch{break;}
 }
 assert.throws(()=>process.kill(pid,0));
});

async function networkFixture(type){
 const sessions=new Map(),servers=[];
 const server=http.createServer(async(req,res)=>{
  try{
   if(req.headers.authorization!=='Bearer fixture-token'){res.writeHead(401).end();return;}
   const url=new URL(req.url,'http://127.0.0.1');
   if(type==='sse'){
    if(req.method==='GET'&&url.pathname==='/sse'){
     const transport=new SSEServerTransport('/messages',res),instance=fixtureServer();
     sessions.set(transport.sessionId,transport);servers.push(instance);
     res.on('close',()=>sessions.delete(transport.sessionId));await instance.connect(transport);return;
    }
    const transport=sessions.get(url.searchParams.get('sessionId'));
    if(!transport){res.writeHead(404).end();return;}
    await transport.handlePostMessage(req,res);return;
   }
   let body;
   if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;body=JSON.parse(raw);}
   let transport=sessions.get(req.headers['mcp-session-id']);
   if(!transport&&isInitializeRequest(body)){
    const instance=fixtureServer();servers.push(instance);
    transport=new StreamableHTTPServerTransport({sessionIdGenerator:randomUUID,
     onsessioninitialized:id=>sessions.set(id,transport)});
    await instance.connect(transport);
   }
   if(!transport){res.writeHead(404).end();return;}
   await transport.handleRequest(req,res,body);
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {url:'http://127.0.0.1:'+server.address().port+(type==='sse'?'/sse':'/mcp'),
  async close(){for(const s of servers)try{await s.close();}catch{}server.closeAllConnections();await new Promise(r=>server.close(r));}};
}
for(const type of ['http','sse'])test(type+' connects with headers and executes tools',async t=>{
 const remote=await networkFixture(type);t.after(()=>remote.close());
 const {manager}=setup(t,{remote:{url:remote.url,type,allowLocal:true,headers:{Authorization:'Bearer fixture-token'}}});
 await manager.connect('remote',true);
 manager.selectTool('remote','echo',true,true);
 assert.match(await manager.callTool('remote','echo',{message:'network'},{plan:true}),/network/);
 assert.match(await manager.getPrompt('remote','greet',{name:'Remote'}),/Hello Remote/);
 assert(!JSON.stringify(manager.status()).includes('fixture-token'));
 await manager.close();
});
test('changing a configuration invalidates its saved tool grants',async t=>{
 const config={local:{command:process.execPath,args:[fixture]}};
 const {manager,data}=setup(t,config);
 await manager.connect('local',true);manager.selectTool('local','echo',true,true);
 config.local.env={NEW_SETTING:'changed'};
 fs.writeFileSync(path.join(data,'mcp.json'),JSON.stringify({mcpServers:config}));
 await manager.reload();
 assert.equal(manager.status().servers[0].autoConnect,false);
 await manager.connect('local',true);
 assert.equal(manager.status().servers[0].tools.find(t=>t.name==='echo').enabled,false);
});
