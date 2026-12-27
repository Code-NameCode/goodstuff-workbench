import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createCustomTabs} from '../server/custom-tabs.mjs';
import {createTabToolTransport,callCustomTabTool,piCustomTabTools} from '../server/custom-tab-tools.mjs';
import {Type} from 'typebox';
import http from 'node:http';
import {createPiProviders} from '../server/pi-providers.mjs';
import {generateCustomTab} from '../server/custom-tab-generate.mjs';

function fixture(){
 const db={},changes=[];
 const service=createCustomTabs({db,activeProject:id=>{if(!['a','b'].includes(id))throw Error('Project not found');},changed:()=>changes.push(structuredClone(db))});
 return {db,changes,service};
}
test('tabs validate state, isolate projects and survive serialization',()=>{
 const {db,changes,service}=fixture();
 const board=service.create('a',{name:'Ideas',type:'whiteboard',config:{nodes:[{id:'n1',type:'sticky',text:'One',x:0,y:0},{id:'n2',type:'shape',text:'Two',x:100,y:20}],edges:[{id:'e1',from:'n1',to:'n2'}]}});
 assert.deepEqual(service.list('b'),[]);
 assert.throws(()=>service.read('b',board.id),/not found/);
 assert.throws(()=>service.create('a',{name:'Bad',type:'unknown'}),/Unknown/);
 assert.throws(()=>service.update('a',board.id,{revision:1,payload:{operations:[{collection:'edges',action:'upsert',item:{id:'bad',from:'n1',to:'missing'}}]}}),/connection/);
 const updated=service.update('a',board.id,{revision:1,payload:{operations:[{collection:'nodes',action:'remove',id:'n1'}]}});
 assert.equal(updated.revision,2);assert.deepEqual(updated.state.edges,[]);
 assert.throws(()=>service.update('a',board.id,{revision:1,payload:{name:'Stale'}}),/changed/);
 assert.throws(()=>service.remove('a',board.id,1),/changed/);
 const restored=createCustomTabs({db:JSON.parse(JSON.stringify(db)),activeProject:()=>{},changed:()=>{}});
 assert.equal(restored.read('a',board.id).state.nodes[0].id,'n2');
 assert.equal(changes.length,2);
 service.remove('a',board.id,2);assert.deepEqual(service.list('a'),[]);
});
test('task operations and description templates',()=>{
 const {service}=fixture();
 const tab=service.create('a',{description:'Design\nTest',type:'todo'});
 assert.equal(tab.state.items.length,2);
 const item=tab.state.items[0];
 const next=service.update('a',tab.id,{revision:1,payload:{operations:[{collection:'items',action:'upsert',item:{id:item.id,status:'done',priority:'high'}}]}});
 assert.equal(next.state.items[0].status,'done');assert.equal(next.state.items[0].priority,'high');
 assert.throws(()=>service.update('a',tab.id,{revision:2,payload:{operations:[{collection:'items',action:'upsert',item:{id:item.id,status:'invalid'}}]}}),/task/);
});
test('agent tools share the service and scoped grants expire or restrict writes',()=>{
 const {service}=fixture(),transport=createTabToolTransport(service);
 const build=transport.grant('a',false),plan=transport.grant('a',true);
 const call=(grant,name,args)=>transport.handle(grant.token,{id:1,method:'tools/call',params:{name,arguments:args}}).result;
 const tab=JSON.parse(call(build,'create_tab',{name:'Tasks',type:'todo'}).content[0].text);
 assert.equal(JSON.parse(call(plan,'read_tab',{tab_id:tab.id}).content[0].text).id,tab.id);
 assert.equal(call(plan,'delete_tab',{tab_id:tab.id,revision:1}).isError,true);
 assert.equal(piCustomTabTools(Type,service,'a',true).length,2);
 assert.throws(()=>callCustomTabTool(service,'b','read_tab',{tab_id:tab.id}),/not found/);
 build.close();assert.throws(()=>call(build,'list_tabs',{}),/expired/);plan.close();
});
test('description generation uses a configured provider and validates its result',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'custom-tab-generation-'));
 const storage={encrypt:s=>Buffer.from(s),decrypt:b=>b.toString()};
 let requested=false;
 const server=http.createServer(async(req,res)=>{
  for await(const _ of req){}requested=true;
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const content=JSON.stringify({name:'Release plan',type:'todo',icon:'flag',config:{items:[{id:'ship',text:'Ship',priority:'high',status:'todo'}]}});
  const send=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'test',object:'chat.completion.chunk',created:1,model:'fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n');
  send({role:'assistant',content});send({},'stop');res.end('data: [DONE]\n\n');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const providers=createPiProviders(dir,storage);
  providers.upsert({id:'fixture',name:'Fixture',api:'openai-completions',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1',apiKey:'fixture',models:[{id:'fixture'}]});
  const result=await generateCustomTab({description:'Track the release'},providers,dir);
  assert.equal(requested,true);assert.equal(result.name,'Release plan');assert.equal(result.config.items[0].text,'Ship');
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
