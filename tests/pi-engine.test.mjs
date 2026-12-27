import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createPiProviders} from '../server/pi-providers.mjs';
import {startPiTurn} from '../server/pi-engine.mjs';
import {createAgentStream} from '../server/agent-stream.mjs';

// Test-only storage adapter. Production uses the desktop vault or AES-GCM.
const storage={encrypt:s=>Buffer.from(Buffer.from(s).toString('base64')),decrypt:b=>Buffer.from(b.toString(),'base64').toString()};
test('Pi streams tools, resumes context and applies provider changes without restarting', {timeout:60000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-pi-test-'));
 fs.writeFileSync(path.join(dir,'sample.txt'),'fixture contents');
 const requests=[];
 const server=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  const data=JSON.parse(body);requests.push({data,authorization:req.headers.authorization,custom:req.headers['x-fixture']});
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const send=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'chat-test',object:'chat.completion.chunk',created:1,model:'fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n');
  if(requests.length===1){
   send({role:'assistant',tool_calls:[{index:0,id:'call_1',type:'function',function:{name:'read',arguments:'{"path":"sample.txt"}'}}]});
   send({},'tool_calls');
  }else{send({role:'assistant',content:'Fixture completed.'});send({},'stop');}
  res.end('data: [DONE]\n\n');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const providers=createPiProviders(dir,storage);
  const config={id:'fixture',name:'Fixture',api:'openai-completions',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1',
   apiKey:'test-secret',headers:{'X-Fixture':'first'},models:[{id:'fixture'}],enabled:true};
  const publicConfig=providers.upsert(config);
  assert.equal(publicConfig.hasKey,true);assert.equal(publicConfig.apiKey,undefined);
  assert(!fs.readFileSync(path.join(dir,'pi-providers.enc'),'utf8').includes('test-secret'));
  const record={id:'session-test'},output={text:''},stream=createAgentStream(output,'pi');
  const turn=startPiTurn({record,project:{path:dir},model:'fixture/fixture',providers,data:dir,plan:false,context:Promise.resolve('Read sample.txt'),onEvent:e=>stream.consume(e)});
  await turn.done;stream.finish();
  assert.match(output.text,/Fixture completed/);
  assert(output.events.some(e=>e.label==='read'&&e.status==='completed'));
  assert.equal(requests[0].authorization,'Bearer test-secret');assert.equal(requests[0].custom,'first');
  assert(requests[1].data.messages.some(m=>m.role==='tool'&&JSON.stringify(m.content).includes('fixture contents')));
  providers.upsert({...publicConfig,apiKey:'new-secret',headers:{'X-Fixture':'second'}},'fixture');
  const next=startPiTurn({record,project:{path:dir},model:'fixture/fixture',providers,data:dir,plan:true,context:Promise.resolve('Continue'),onEvent:e=>stream.consume(e)});
  await next.done;
  assert.equal(requests.at(-1).authorization,'Bearer new-secret');assert.equal(requests.at(-1).custom,'second');
  assert(requests.at(-1).data.messages.some(m=>m.role==='tool'));
  const reopened=createPiProviders(dir,storage);assert.equal(reopened.get('fixture').apiKey,'new-secret');
  reopened.remove('fixture');assert.equal(reopened.models().length,0);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});

test('Pi connects to a custom Anthropic-compatible endpoint', {timeout:60000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-pi-anthropic-'));
 let request;
 const server=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  request={url:req.url,headers:req.headers,body:JSON.parse(body)};
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const send=(type,extra)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...extra})+'\n\n');
  send('message_start',{message:{id:'msg_test',type:'message',role:'assistant',model:'fixture',content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:2,output_tokens:0}}});
  send('content_block_start',{index:0,content_block:{type:'text',text:''}});
  send('content_block_delta',{index:0,delta:{type:'text_delta',text:'Anthropic fixture completed.'}});
  send('content_block_stop',{index:0});
  send('message_delta',{delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:4}});
  send('message_stop',{});res.end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const providers=createPiProviders(dir,storage);
  providers.upsert({id:'custom',name:'Custom',api:'anthropic-messages',baseUrl:'http://127.0.0.1:'+server.address().port,
   apiKey:'test-secret',headers:{'X-Fixture':'anthropic'},models:[{id:'fixture'}]});
  const output={text:''},stream=createAgentStream(output,'pi');
  await startPiTurn({record:{id:'anthropic'},project:{path:dir},model:'custom/fixture',providers,data:dir,plan:true,
   context:Promise.resolve('Hello'),onEvent:e=>stream.consume(e)}).done;
  assert.match(output.text,/Anthropic fixture completed/);
  assert.equal(new URL(request.url,'http://localhost').pathname,'/v1/messages');assert.equal(request.headers['x-api-key'],'test-secret');
  assert.equal(request.headers['x-fixture'],'anthropic');
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
