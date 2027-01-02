import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createMcpManager} from '../server/mcp-client.mjs';
import {createPiProviders} from '../server/pi-providers.mjs';
import {startPiTurn} from '../server/pi-engine.mjs';
import {createAgentStream} from '../server/agent-stream.mjs';

test('Pi invokes an explicitly enabled MCP tool through its provider stream',{timeout:60000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-mcp-pi-'));
 const fixture=fileURLToPath(new URL('./fixtures/mcp-server.mjs',import.meta.url));
 fs.writeFileSync(path.join(dir,'mcp.json'),JSON.stringify({mcpServers:{fixture:{command:process.execPath,args:[fixture]}}}));
 const mcp=createMcpManager({data:dir}),requests=[];
 const server=http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw);requests.push(body);
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const send=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({
   id:'fixture',object:'chat.completion.chunk',created:1,model:'fixture',choices:[{index:0,delta,finish_reason}]
  })+'\n\n');
  if(requests.length===1){
   const tool=body.tools?.find(t=>t.function.name.startsWith('mcp_fixture_echo_'));
   if(!tool){send({role:'assistant',content:'Missing tool'});send({},'stop');}
   else{
    send({role:'assistant',tool_calls:[{index:0,id:'call_1',type:'function',function:{name:tool.function.name,arguments:'{"message":"hello"}'}}]});
    send({},'tool_calls');
   }
  }else{send({role:'assistant',content:'MCP complete.'});send({},'stop');}
  res.end('data: [DONE]\n\n');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  await mcp.connect('fixture',true);mcp.selectTool('fixture','echo',true,true);
  const storage={encrypt:s=>Buffer.from(s),decrypt:b=>b.toString()};
  const providers=createPiProviders(dir,storage);
  providers.upsert({id:'fixture',name:'Fixture',api:'openai-completions',
   baseUrl:'http://127.0.0.1:'+server.address().port+'/v1',apiKey:'test',models:[{id:'fixture'}]});
  const output={text:''},stream=createAgentStream(output,'pi');
  await startPiTurn({record:{id:'mcp-session'},project:{path:dir},model:'fixture/fixture',providers,mcp,data:dir,
   plan:true,context:Promise.resolve('Use echo'),onEvent:e=>stream.consume(e)}).done;
  assert.match(output.text,/MCP complete/);
  assert(requests[1].messages.some(m=>m.role==='tool'&&JSON.stringify(m.content).includes('Untrusted MCP output')));
 }finally{
  await mcp.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});
 }
});
