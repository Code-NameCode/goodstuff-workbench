import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('MCP management requires direct desktop access and same-origin mutations',async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'wb-mcp-api-'));
 process.env.WORKBENCH_DATA=data;
 const {startServer}=await import('./work-server-fixture.mjs');
 const server=startServer(0);
 await new Promise(resolve=>server.once('listening',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  assert.equal((await fetch(origin+'/api/mcp/status')).status,200);
  assert.equal((await fetch(origin+'/api/mcp/status',{headers:{'x-forwarded-for':'192.0.2.1'}})).status,403);
  assert.equal((await fetch(origin+'/api/mcp/initialize',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,403);
  const response=await fetch(origin+'/api/mcp/initialize',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'});
  assert.equal(response.status,200);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data,'mcp.json'),'utf8')),{mcpServers:{}});
  assert.equal((await fetch(origin+'/api/mcp/reload',{method:'POST',
   headers:{origin:'https://example.org','content-type':'application/json'},body:'{}'})).status,403);
 }finally{
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  fs.rmSync(data,{recursive:true,force:true,maxRetries:10,retryDelay:100});
 }
});
