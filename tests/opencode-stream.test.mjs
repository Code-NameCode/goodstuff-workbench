import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {EventEmitter,once} from 'node:events';
import {createOpenCodeServer} from '../server/opencode-server.mjs';
import {createAgentStream} from '../server/agent-stream.mjs';
import {linkedContext,socialReply,promptLinks} from '../server/prompt-links.mjs';

test('OpenCode streams interleaved text, tool input and permission decisions',async()=>{
 let events,permission,stopped=false;
 const server=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  if(req.url==='/api/session'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:{id:'ses_test'}}));return;}
  if(req.url==='/api/event'){events=res;res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('data: {"type":"server.connected"}\n\n');return;}
  if(req.url.endsWith('/reply')){permission=JSON.parse(body);res.writeHead(204);res.end();return;}
  if(req.url.endsWith('/prompt')){res.end('{}');return;}
  res.writeHead(404);res.end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const child=new EventEmitter(),session={title:'test'},output={text:''},stream=createAgentStream(output,'opencode');
 child.stdout=new EventEmitter();
 const errors=[];
 const runner=createOpenCodeServer({child,session,project:{path:process.cwd()},context:Promise.resolve('Do work'),password:'test',emit:e=>stream.consume(e),fail:e=>errors.push(e),stop:()=>{stopped=true;}});
 const wait=async condition=>{for(let i=0;i<200&&!condition();i++)await new Promise(r=>setTimeout(r,10));assert.ok(condition());};
 const send=(type,data)=>events.write('data: '+JSON.stringify({type,data:{sessionID:'ses_test',...data}})+'\n\n');
 try{
  child.stdout.emit('data',Buffer.from('server listening on http://127.0.0.1:'+server.address().port));
  await wait(()=>events);
  send('session.text.delta',{assistantMessageID:'m',ordinal:0,delta:'I will inspect. '});
  send('session.tool.input.started',{id:'t',name:'read'});
  send('session.tool.input.delta',{id:'t',delta:'{"path":"README.md"}'});
  send('permission.asked',{id:'p',action:'read',resources:['README.md']});
  await wait(()=>output.events?.some(e=>e.permissionId==='p'));
  assert.deepEqual(output.parts.map(p=>p.type),['text','activity','activity']);
  await runner.replyPermission('p','once');assert.equal(permission.decision,'once');
  send('permission.replied',{requestID:'p',reply:'once'});
  send('session.tool.success',{id:'t',content:[{type:'text',text:'ok'}]});
  send('session.text.delta',{assistantMessageID:'m',ordinal:1,delta:'Done.'});
  await wait(()=>output.text.includes('Done.'));
  assert.deepEqual(output.parts.map(p=>p.type),['text','activity','activity','text']);
  assert.equal(output.events.find(e=>e.id==='tool:t').status,'completed');
  send('session.execution.succeeded',{});
  await wait(()=>stopped);assert.equal(runner.finished,true);assert.deepEqual(errors,[]);
 }finally{child.emit('close');events?.end();server.closeAllConnections();server.close();}
});

test('OpenCode resumes sessions when agent and model updates return no content',async()=>{
 let events,stopped=false;const calls=[];
 const server=http.createServer(async(req,res)=>{
  calls.push(req.url);
  if(req.url.endsWith('/agent')||req.url.endsWith('/model')){res.writeHead(204);res.end();return;}
  if(req.url==='/api/event'){events=res;res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('data: {"type":"server.connected"}\n\n');return;}
  if(req.url.endsWith('/prompt')){res.end('{}');setTimeout(()=>events.write('data: '+JSON.stringify({type:'session.execution.succeeded',data:{sessionID:'ses_existing'}})+'\n\n'),20);return;}
  res.writeHead(404);res.end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const child=new EventEmitter();child.stdout=new EventEmitter();
 const errors=[],runner=createOpenCodeServer({child,session:{remoteId:'ses_existing'},project:{path:process.cwd()},context:'Screenshot',model:'provider/model',password:'test',emit:()=>{},fail:e=>errors.push(e),stop:()=>{stopped=true;}});
 try{
  child.stdout.emit('data',Buffer.from('server listening on http://127.0.0.1:'+server.address().port));
  for(let i=0;i<200&&!stopped;i++)await new Promise(r=>setTimeout(r,10));
  assert.deepEqual(errors,[]);assert(stopped&&runner.finished);
  assert(calls.includes('/api/session/ses_existing/model'));assert(calls.includes('/api/session/ses_existing/agent'));assert(calls.includes('/api/session/ses_existing/prompt'));
 }finally{child.emit('close');events?.end();server.closeAllConnections();server.close();}
});

test('linked GitHub sources are supplied explicitly and failures remain visible',async()=>{
 assert.equal(socialReply('Thank you!'),'You’re welcome!');
 assert.equal(socialReply('Thanks, now fix the app'),null);
 const url='https://github.com/Example/project';
 assert.deepEqual(promptLinks('Make a page for ['+url+']('+url+')'),[url]);
 const context=await linkedContext('Make a page for '+url,{fetcher:async()=>({ok:true,json:async()=>({encoding:'base64',content:Buffer.from('# External project').toString('base64')})})});
 assert.match(context,/# External project/);assert.match(context,/Do not substitute local files/);
 const missing=await linkedContext(url,{fetcher:async()=>({ok:false}),readPrivate:async()=>{throw Error('unavailable');},readWeb:async()=>{throw Error('README unavailable');}});
 assert.match(missing,/README unavailable/);
});
