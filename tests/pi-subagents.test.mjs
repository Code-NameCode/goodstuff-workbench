import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createPiProviders} from '../server/pi-providers.mjs';
import {createSubagents} from '../server/subagents.mjs';
import {startPiTurn} from '../server/pi-engine.mjs';

test('Pi delegates a read-only review through the configured provider',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-pi-delegate-'));
 let parentCalls=0,childCalls=0;const requests=[];
 const server=http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw),tools=body.tools||[],parent=tools.some(t=>t.function?.name==='delegate_research');
  requests.push(tools.map(t=>t.function?.name));
  const chunk=(delta,finish_reason=null)=>JSON.stringify({id:'fixture',object:'chat.completion.chunk',model:'model',choices:[{index:0,delta,finish_reason}]});
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  if(parent&&++parentCalls===1){
   res.write('data: '+chunk({role:'assistant',tool_calls:[{index:0,id:'call_1',type:'function',function:{name:'delegate_research',arguments:'{"task":"Review"}'}}]})+'\n\n');
   res.write('data: '+chunk({},'tool_calls')+'\n\n');
  }else{
   if(!parent)childCalls++;
   res.write('data: '+chunk({role:'assistant',content:parent?'Review received.':'Review findings.'})+'\n\n');
   res.write('data: '+chunk({},'stop')+'\n\n');
  }
  res.end('data: [DONE]\n\n');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>{server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true});});
 const providers=createPiProviders(dir,{encrypt:s=>Buffer.from(s),decrypt:b=>b.toString()});
 providers.upsert({id:'p',name:'Fixture',api:'openai-completions',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1',models:[{id:'model'}]});
 const events=[],subagents=createSubagents({findProject:()=>({path:dir}),safeFile:()=>{throw Error('Denied');},providers});
 const grant=subagents.grant({agent:{kind:'pi'},model:'p/model',onEvent:e=>events.push(e)});
 const turn=startPiTurn({record:{id:randomUUID()},project:{path:dir},model:'p/model',providers,data:dir,plan:true,subagents,subagentGrant:grant,
  context:Promise.resolve('Ask a reviewer to review.'),onEvent:()=>{}});
 try{await turn.done;assert.equal(childCalls,1);assert.deepEqual(events.map(e=>e.status),['running','completed'],JSON.stringify(requests));}
 finally{grant.close();}
});
