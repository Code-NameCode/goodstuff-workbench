import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {randomBytes} from 'node:crypto';

test('/skill creates a saved library entry through Pi and exposes it to the composer', {timeout:60000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-skill-command-'));
 process.env.WORKBENCH_DATA=dir;
 process.env.WORKBENCH_VAULT_KEY=randomBytes(32).toString('base64');
 let request;
 const provider=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;request=JSON.parse(body);
  const text='Created.\n\n```workbench-skill\n'+JSON.stringify({operation:'create',name:'review-release',description:'Review releases.',instructions:'Check release changes for regressions.'})+'\n```';
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const send=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'test',object:'chat.completion.chunk',created:1,model:'fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n');
  send({role:'assistant',content:text});send({},'stop');res.end('data: [DONE]\n\n');
 });
 await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
 const {startServer}=await import('./work-server-fixture.mjs');
 const server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const api=async(route,method='GET',body)=>{
  const res=await fetch(base+'/api/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  assert.ok(res.ok,await res.clone().text());return res.json();
 };
 try{
  await api('providers','POST',{id:'fixture',name:'Fixture',api:'openai-completions',baseUrl:'http://127.0.0.1:'+provider.address().port+'/v1',apiKey:'test',models:[{id:'fixture'}]});
  const session=await api('sessions','POST',{agent:'pi',model:'fixture/fixture',prompt:'/skill Review release changes for regressions'});
  let finished;
  for(let i=0;i<200;i++){
   finished=(await api('state')).sessions.find(item=>item.id===session.id);
   if(finished.status!=='running'&&finished.status!=='queued')break;
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.equal(finished.status,'completed',JSON.stringify(finished.messages));
  assert.equal(request.tools?.length||0,0);
  const skills=await api('skills');assert.equal(skills[0].name,'review-release');
  assert.match(finished.messages.at(-1).text,/Saved \/review-release/);
  const catalog=await api('composer/context?q=review');assert.ok(catalog.skills.some(skill=>skill.name==='review-release'));
 }finally{
  provider.closeAllConnections();await new Promise(resolve=>provider.close(resolve));
  await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});
 }
});
