import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createCouncil,collectCouncilContext,councilRequestHeaders,councilErrorMessage,councilCompletionOptions} from '../server/council.mjs';

test('Council reserves answer room and explicitly uses supported GLM reasoning controls',()=>{
 const options=councilCompletionOptions({id:'glm-5.3-flash',maxTokens:16384,reasoning:false},{api:'openai-completions'},8192);
 assert.equal(options.maxTokens,8192);
 assert.deepEqual(options.onPayload({model:'glm-5.3-flash',thinking:{type:'disabled'}}),{model:'glm-5.3-flash',thinking:{type:'enabled'},reasoning_effort:'low'});
 assert.equal(councilCompletionOptions({id:'hy4.1-flash',maxTokens:4096,reasoning:true},{api:'openai-completions'},8192).maxTokens,4096);
});

test('OpenCode Go requests identify the real client and preserve discussion affinity',()=>{
 const headers=councilRequestHeaders({baseUrl:'https://opencode.ai/inference/go/openai/v1',headers:{'user-agent':'generic','X-Opencode-Session':'old',Custom:'preserved'}},'discussion-1');
 assert.equal(headers['x-opencode-session'],'discussion-1');assert.equal(headers['User-Agent'],'Goodstuff-Work/0.5.0');assert.equal(headers.Custom,'preserved');assert.equal(headers['X-Opencode-Session'],undefined);
 assert.deepEqual(councilRequestHeaders({baseUrl:'https://other.example/v1',headers:{Custom:'value'}},'id'),{Custom:'value'});
});
test('Council shows useful errors without credentials',()=>{
 const error=councilErrorMessage(Error('403 Invalid credential my-test-key. Authorization: Bearer abc123'),{apiKey:'my-test-key'});
 assert.match(error,/403/);assert.doesNotMatch(error,/my-test-key|abc123/);
 assert.match(councilErrorMessage(Error('aborted'),{},AbortSignal.abort()),/timed out/);
});

const models=['p/a','p/b','p/c'];
function fixture(call){
 const db={sessions:[{id:'untouched',projectId:'a',messages:[{role:'user',text:'Private project message'}]}],projectMemory:{a:{entries:[{text:'Untouched memory'}]}}};
 let contextReads=0;
 const council=createCouncil({db,changed(){},providers:{models:()=>models.map(id=>({id,label:id}))},data:'unused',findProject(id){if(!['a','b'].includes(id))throw Error('Project not found');return {id};},contextFor(project){contextReads++;return {text:'PROJECT '+project.id,sources:['README.md'],omitted:[]};},call});
 return {db,council,reads:()=>contextReads};
}
async function done(council,id){for(let i=0;i<200;i++){const item=council.get(id);if(item.status!=='running')return item;await new Promise(r=>setTimeout(r,5));}throw Error('Council did not finish');}
test('discusses in rounds, synthesizes and keeps project state isolated',async()=>{
 const calls=[];
 const {council,db,reads}=fixture(async request=>{calls.push(JSON.parse(request.prompt));request.onDelta('live');return calls.at(-1).instruction.startsWith('Synthesize')?'## Conclusion\nUse a focused fix.\n```json\n["What should we test next?"]\n```':'Assess the evidence.';});
 const original=JSON.stringify({sessions:db.sessions,memory:db.projectMemory});
 const item=council.start({question:'Review the design',projectId:'a',models:models.slice(0,2),rounds:2,useContext:false});
 const result=await done(council,item.id);
 assert.equal(reads(),0);assert.equal(calls.length,5);
 assert.equal(calls[0].discussion.length,0);assert.equal(calls[1].discussion.length,0);
 assert.equal(calls[2].discussion.length,2);assert.equal(calls[0].projectContext,'');
 assert.equal(result.status,'completed');assert.deepEqual(result.followUps,['What should we test next?']);
 assert.equal(JSON.stringify({sessions:db.sessions,memory:db.projectMemory}),original);
 assert.equal(council.list('b').length,0);assert.equal(council.list('a').length,1);
 const persisted=JSON.parse(JSON.stringify(db));
 const restored=createCouncil({db:persisted,changed(){},providers:{},findProject(){}});
 assert.equal(restored.get(item.id).conclusion,result.conclusion);
 restored.remove(item.id);assert.equal(persisted.councils.length,0);
});
test('context is opt in and follow-ups cannot cross its boundary',async()=>{
 const calls=[];const {council,reads}=fixture(async r=>{calls.push(JSON.parse(r.prompt));return 'A useful view.';});
 const item=council.start({question:'Review',projectId:'a',models:models.slice(0,2),rounds:1,useContext:true});
 await done(council,item.id);assert.equal(reads(),1);assert.equal(calls[0].projectContext,'PROJECT a');
 assert.throws(()=>council.start({question:'Follow up',projectId:'a',models:models.slice(0,2),rounds:1,useContext:false,parentId:item.id}),/new discussion/);
 assert.throws(()=>council.start({question:'Follow up',projectId:'b',models:models.slice(0,2),rounds:1,useContext:true,parentId:item.id}),/new discussion/);
 for(const rounds of [0,6,1.5])assert.throws(()=>council.start({question:'Test',models,rounds}));
 assert.throws(()=>council.start({question:'Test',models:['p/a'],rounds:1}));
});
test('model failures do not produce false consensus and stop cancels requests',async()=>{
 const failed=fixture(async r=>{if(r.modelId==='p/b')throw Error('Failure');return 'Only one view';});
 const item=failed.council.start({question:'Test',models:models.slice(0,2),rounds:1});
 assert.equal((await done(failed.council,item.id)).status,'incomplete');assert.equal(item.conclusion,'');
 let aborted=0;
 const stopped=fixture(r=>new Promise((resolve,reject)=>{r.signal.addEventListener('abort',()=>{aborted++;reject(Error('Stopped'));},{once:true});}));
 const run=stopped.council.start({question:'Test',models:models.slice(0,2),rounds:2});
 stopped.council.stop(run.id);await new Promise(r=>setTimeout(r,20));assert.equal(aborted,2);assert.equal(run.status,'stopped');
});
test('context collection stays in selected project and skips hidden files',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'council-context-'));
 try{
  fs.writeFileSync(path.join(root,'README.md'),'Project A facts');
  fs.writeFileSync(path.join(root,'.env'),'PRIVATE SECRET');
  const db={sessions:[{projectId:'a',title:'A history',messages:[{role:'user',text:'A workflow'}]},{projectId:'b',title:'B history',messages:[{role:'user',text:'B secret'}]}]};
  const result=collectCouncilContext({project:{id:'a',path:root},question:'README',db,safeFile:(_id,file)=>path.join(root,file),projectContext:{prompt:()=>''},projectMemory:{prompt:()=>''}});
  assert.match(result.text,/Project A facts/);assert.match(result.text,/A workflow/);assert.doesNotMatch(result.text,/B secret|PRIVATE SECRET/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
