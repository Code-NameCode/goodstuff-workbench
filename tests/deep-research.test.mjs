import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createDeepResearch,groundedClaims,parseResearchJson,questionUrls} from '../server/deep-research.mjs';
import {createResearchSearch} from '../server/research-search.mjs';
import {starterTemplate} from '../server/research-templates.mjs';
import {createPiProviders} from '../server/pi-providers.mjs';

const quote='The measured result was 42 units in the published experiment.';
const providers={models:()=>[{id:'p/model'}],get:()=>({})};
const findProject=id=>{if(!['a','b'].includes(id))throw Error('Project not found');return {id};};
function fixture(data,overrides={}){
 const search={status:()=>({configured:true}),search:async()=>[{url:'https://example.org/study',title:'Study'}]};
 const read=async url=>({finalUrl:url,title:'Study',text:quote+' Additional background for the experiment and its published results.'});
 const call=async({system,prompt})=>{
  const p=JSON.parse(prompt);
  if(system.includes('"queries"'))return JSON.stringify({queries:['experiment result'],gaps:['What was measured?']});
  if(system.includes('"claims"'))return JSON.stringify({claims:[{text:'The result was 42 units.',sourceId:'S1',quote}]});
  if(system.includes('"accepted"'))return JSON.stringify({accepted:p.candidates.map(c=>c.id),limitations:[],gaps:[]});
  if(system.includes('"assignments"'))return JSON.stringify({assignments:Object.fromEntries(p.sections.map(s=>[s.id,p.claims.map(c=>c.id)]))});
  if(system.includes('"checks"'))return JSON.stringify({checks:[]});
  throw Error('Unexpected call');
 };
 return createDeepResearch({data,findProject,providers,search,read,call,...overrides});
}
async function settled(engine,id){
 for(let i=0;i<300;i++){const r=engine.get(id);if(r.status!=='running')return r;await new Promise(resolve=>setTimeout(resolve,5));}
 throw Error('Run did not settle');
}
function temporary(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-research-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
test('reads supplied URLs before searching and preserves evidence when search is blocked',async t=>{
 const data=temporary(t),events=[];
 assert.deepEqual(questionUrls('Read https://blood-lang.org/ and https://blood-lang.org/.'),['https://blood-lang.org/']);
 const engine=fixture(data,{
  read:async url=>{events.push('read');return {finalUrl:url,title:'Blood Lang',text:quote+' Additional background for the experiment.'};},
  search:{status:()=>({configured:true,selected:'bing'}),search:async()=>{events.push('search');throw Object.assign(Error('Search limited'),{code:'SEARCH_BLOCKED',nonRetryable:true});}}
 });
 const run=engine.start({question:'Explain https://blood-lang.org/',mode:'quick',model:'p/model'});
 const result=await settled(engine,run.id);
 assert.equal(result.status,'completed',result.error);assert.deepEqual(events,['read','search']);
 assert.equal(result.sources[0].url,'https://blood-lang.org/');assert.match(result.report,/Search limited/);
});
test('blocked search without sources can resume using an explicitly selected provider',async t=>{
 const data=temporary(t);
 const engine=fixture(data,{search:{status:()=>({configured:true,selected:'bing'}),search:async(q,signal,provider)=>{
  if(provider==='bing')throw Object.assign(Error('Search limited'),{code:'SEARCH_BLOCKED',nonRetryable:true});
  assert.equal(provider,'duckduckgo');return [{url:'https://example.org/study'}];
 }}});
 const run=engine.start({question:'Result?',mode:'quick',model:'p/model'});
 assert.equal((await settled(engine,run.id)).status,'failed');await new Promise(r=>setImmediate(r));
 engine.resume(run.id,'duckduckgo');
 const result=await settled(engine,run.id);assert.equal(result.status,'completed',result.error);assert.equal(result.searchProvider,'duckduckgo');
});
test('only exact retrieved passages can ground claims',()=>{
 const sources=[{id:'S1',text:quote}];
 assert.equal(groundedClaims([{text:'Result is 42 units.',sourceId:'S1',quote},{text:'Invented result.',sourceId:'S2',quote},{text:'Fake quoted result.',sourceId:'S1',quote:'This quote was never in the source.'}],sources).length,1);
 assert.deepEqual(parseResearchJson('{"ok":true}'),{ok:true});
 assert.throws(()=>parseResearchJson('[]'));
 assert.deepEqual(parseResearchJson('Here is the result:\n{"text":"a } inside a string"}\nDone.'),{text:'a } inside a string'});
 assert.throws(()=>parseResearchJson('{"claims":[{"text":"unfinished'),e=>e.code==='RESEARCH_JSON_INVALID');
});
test('retries truncated model JSON and completes with verified evidence',async t=>{
 const data=temporary(t);let extractions=0;
 const call=async({system,prompt})=>{
  const p=JSON.parse(prompt);
  if(system.includes('"queries"'))return JSON.stringify({queries:['study'],gaps:[]});
  if(system.includes('"claims"')){
   if(++extractions===1)return '{"claims":[{"text":"The measured';
   return JSON.stringify({claims:[{text:'The result was 42 units.',sourceId:'S1',quote}]});
  }
  if(system.includes('"accepted"'))return JSON.stringify({accepted:p.candidates.map(c=>c.id),gaps:[]});
  if(system.includes('"assignments"'))return JSON.stringify({assignments:Object.fromEntries(p.sections.map(s=>[s.id,p.claims.map(c=>c.id)]))});
  return '{"checks":[]}';
 };
 const engine=fixture(data,{call}),run=engine.start({question:'Result?',mode:'quick',model:'p/model'});
 const result=await settled(engine,run.id);assert.equal(result.status,'completed',result.error);
 assert.equal(extractions,2);assert.match(result.report,/42 units/);
});
test('malformed writer output falls back to verified claims and records the limitation',async t=>{
 const data=temporary(t);let writes=0;
 const call=async({system,prompt})=>{
  const p=JSON.parse(prompt);
  if(system.includes('"queries"'))return '{"queries":["study"],"gaps":[]}';
  if(system.includes('"claims"'))return JSON.stringify({claims:[{text:'The result was 42 units.',sourceId:'S1',quote}]});
  if(system.includes('"accepted"'))return JSON.stringify({accepted:p.candidates.map(c=>c.id),gaps:[]});
  if(system.includes('"assignments"')){writes++;return '{"assignments":{"summary":["unfinished';}
  return '{"checks":[]}';
 };
 const engine=fixture(data,{call}),run=engine.start({question:'Result?',mode:'deep',model:'p/model'});
 const result=await settled(engine,run.id);assert.equal(result.status,'completed',result.error);
 assert.equal(writes,3);assert.match(result.report,/42 units/);assert.match(result.report,/writer:.*invalid JSON/);
});
test('resume preserves retrieved sources when a provider fails during extraction',async t=>{
 const data=temporary(t);
 const broken=fixture(data,{call:async({system})=>{
  if(system.includes('"queries"'))return '{"queries":["study"],"gaps":[]}';
  throw Error('Provider unavailable');
 }});
 const run=broken.start({question:'Result?',mode:'quick',model:'p/model'});
 const failed=await settled(broken,run.id);assert.equal(failed.status,'failed');
 await new Promise(r=>setImmediate(r));
 assert.equal(failed.checkpoint.pending.phase,'extract');
 const restored=fixture(data,{search:{status:()=>({configured:true}),search:async()=>{throw Error('Unexpected repeated search');}},read:async()=>{throw Error('Unexpected repeated read');}});
 restored.resume(run.id);const result=await settled(restored,run.id);
 assert.equal(result.status,'completed',result.error);assert.equal(result.usage.searches,1);assert.equal(result.usage.documents,1);
});
test('exhausted search budget produces a report from existing evidence',async t=>{
 const data=temporary(t),dir=path.join(data,'deep-research','runs');fs.mkdirSync(dir,{recursive:true});
 const id='12345678-1234-1234-1234-123456789abc',source={id:'S1',url:'https://example.org/study',title:'Study',text:quote,retrieved:new Date().toISOString()};
 const claim={id:'c1',text:'The result was 42 units.',sourceId:'S1',quote,evidence:[{sourceId:'S1',quote}]};
 const checkpoint={round:2,sources:[source],claims:[claim],limitations:[],questions:['What else?'],queries:['study']};
 fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify({id,question:'Result?',mode:'extended',model:'p/model',status:'interrupted',
  created:new Date().toISOString(),updated:new Date().toISOString(),template:starterTemplate('extended'),usage:{searches:31,documents:1,modelCalls:17,estimatedTokens:10000},checkpoint,...checkpoint}));
 const engine=fixture(data,{search:{status:()=>({configured:true}),search:async()=>{throw Error('Unexpected search');}}});
 engine.resume(id);const result=await settled(engine,id);
 assert.equal(result.status,'completed',result.error);assert.match(result.report,/42 units/);assert.match(result.report,/Search budget reached/);
 assert.equal(result.usage.searches,31);
});
test('extended research completes five rounds with bounded evidence batches',async t=>{
 const data=temporary(t);let searches=0;
 const search={status:()=>({configured:true}),search:async q=>{searches++;return [{url:'https://example.org/'+encodeURIComponent(q),title:q}];}};
 const read=async url=>{
  const n=Number(url.split('study-').at(-1)),passage='The measured result for study '+n+' was '+n+' units in the experiment.';
  return {finalUrl:url,title:'Study '+n,text:passage+' Additional background and methodology for this published research study.'};
 };
 const call=async({system,prompt})=>{
  const p=JSON.parse(prompt);
  if(system.includes('"queries"'))return JSON.stringify({queries:Array.from({length:5},(_,i)=>'study-'+((p.round-1)*5+i+1)),gaps:['Further evidence']});
  if(system.includes('"claims"'))return JSON.stringify({claims:p.sources.map(s=>{
   const n=Number(s.title.split(' ').at(-1));return {text:'Study '+n+' measured '+n+' units.',sourceId:s.id,quote:s.text.split(' Additional')[0]};
  })});
  if(system.includes('"accepted"'))return JSON.stringify({accepted:p.candidates.map(c=>c.id),gaps:['Further evidence']});
  if(system.includes('"assignments"'))return JSON.stringify({assignments:Object.fromEntries(p.sections.map(s=>[s.id,p.claims.slice(0,8).map(c=>c.id)]))});
  return '{"checks":[]}';
 };
 const engine=fixture(data,{search,read,call}),run=engine.start({question:'Compare studies',mode:'extended',model:'p/model'});
 const result=await settled(engine,run.id);
 assert.equal(result.status,'completed',result.error);assert.equal(result.round,5);assert.equal(searches,25);
 assert.equal(result.sources.length,25);assert.equal(result.claims.length,25);assert.ok(result.usage.modelCalls<55);
});
test('runs autonomously, snapshots templates, persists reports and isolates projects',async t=>{
 const data=temporary(t),engine=fixture(data);
 const started=engine.start({projectId:'a',question:'What was the result?',mode:'deep',model:'p/model'});
 const changed=starterTemplate('deep');changed.name='My template';changed.markdown='CUSTOM\n'+changed.markdown;
 engine.putTemplate(changed);
 const result=await settled(engine,started.id);
 assert.equal(result.status,'completed',result.error);assert.match(result.report,/\[S1\]\(https:\/\/example.org\/study\)/);
 assert.doesNotMatch(result.report,/CUSTOM/);assert.equal(engine.list('b').length,0);
 const restored=fixture(data);assert.equal(restored.get(started.id).report,result.report);
 assert.equal(restored.templateList().find(m=>m.id==='deep').versions[0].name,'My template');
 assert.throws(()=>engine.start({projectId:'missing',question:'x',mode:'quick',model:'p/model'}));
});
test('installs supplied templates while preserving previous versions and report details',async t=>{
 const data=temporary(t),dir=path.join(data,'deep-research');fs.mkdirSync(dir,{recursive:true});
 const old={id:'old',mode:'quick',name:'Previous custom layout',sections:[{id:'findings',title:'Findings',instruction:''},{id:'sources',title:'Sources',instruction:''}],markdown:'{{title}}\n{{findings}}\n{{sources}}'};
 fs.writeFileSync(path.join(dir,'templates.json'),JSON.stringify({quick:[old]}));
 const engine=fixture(data),quick=engine.templateList().find(m=>m.id==='quick');
 assert.equal(quick.versions[0].format,'goodstuff-v1');assert.equal(quick.versions[1].id,'old');
 const run=engine.start({projectId:'a',mode:'quick',model:'p/model',question:'What was measured?',reportDetails:{title:'Results',preparedFor:'Team',author:'Analyst',confidentiality:'Internal'}});
 const result=await settled(engine,run.id);assert.equal(result.status,'completed',result.error);
 assert.match(result.report,/Results/);assert.match(result.report,/Prepared for Team by Analyst/);assert.match(result.report,/What was measured\?/);assert.match(result.report,/Internal/);
 const restored=fixture(data);assert.equal(restored.templateList().find(m=>m.id==='quick').versions.length,2);
});
test('stop aborts work and resume continues from a durable checkpoint',async t=>{
 const data=temporary(t);
 let began;
 const engine=fixture(data,{call:({signal})=>new Promise((resolve,reject)=>{began=true;signal.addEventListener('abort',()=>reject(signal.reason),{once:true});})});
 const started=engine.start({projectId:'a',question:'Research result',mode:'quick',model:'p/model'});
 assert.ok(began);engine.stop(started.id);
 const stopped=await settled(engine,started.id);assert.equal(stopped.status,'stopped');
 await new Promise(resolve=>setImmediate(resolve));
 const restored=fixture(data);restored.resume(started.id);
 const result=await settled(restored,started.id);assert.equal(result.status,'completed',result.error);
});
test('search failures remain visible and can be retried',async t=>{
 const data=temporary(t),engine=fixture(data,{search:{status:()=>({configured:true}),search:async()=>{throw Error('Search unavailable');}}});
 const run=engine.start({projectId:'a',question:'Research result',mode:'quick',model:'p/model'});
 const result=await settled(engine,run.id);assert.equal(result.status,'failed');assert.match(result.error,/Search unavailable/);
});
test('search credentials are encrypted and never returned by status',async t=>{
 const data=temporary(t),env={WORKBENCH_VAULT_KEY:Buffer.alloc(32,5).toString('base64')};
 let request;
 const search=createResearchSearch({data,env,fetcher:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({web:{results:[{url:'https://example.org',title:'Example'}]}})};}});
 search.configure('secret-key');
 assert.doesNotMatch(fs.readFileSync(path.join(data,'research-search.enc'),'utf8'),/secret-key/);
 assert.doesNotMatch(JSON.stringify(search.status()),/secret-key/);
 assert.equal((await search.search('test',new AbortController().signal)).length,1);
 assert.equal(request.options.headers['X-Subscription-Token'],'secret-key');
 assert.ok(createResearchSearch({data,env}).status().configured);
});
test('resumes from a completed round without repeating its search',async t=>{
 const data=temporary(t);let interrupted=false;
 const call=async({system,prompt,signal})=>{
  const p=JSON.parse(prompt);
  if(system.includes('"queries"')){
   if(p.round===2&&!interrupted){interrupted=true;return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));}
   return JSON.stringify({queries:['result '+p.round],gaps:['More evidence']});
  }
  if(system.includes('"claims"'))return JSON.stringify({claims:[{text:'The result was 42 units.',sourceId:'S1',quote}]});
  if(system.includes('"accepted"'))return JSON.stringify({accepted:p.candidates.map(c=>c.id),gaps:['More evidence']});
  if(system.includes('"assignments"'))return JSON.stringify({assignments:Object.fromEntries(p.sections.map(s=>[s.id,p.claims.map(c=>c.id)]))});
  return JSON.stringify({checks:[]});
 };
 const search={status:()=>({configured:true}),search:async q=>[{url:'https://example.org/'+encodeURIComponent(q)}]};
 const read=async url=>({finalUrl:url,title:'Study',text:quote+' Background and context for the experiment.'});
 const engine=fixture(data,{call,search,read});
 const run=engine.start({projectId:'a',question:'Result?',mode:'deep',model:'p/model'});
 for(let i=0;i<200&&!interrupted;i++)await new Promise(r=>setTimeout(r,5));
 assert.ok(interrupted);assert.equal(engine.get(run.id).checkpoint.round,1);
 engine.stop(run.id);await settled(engine,run.id);await new Promise(r=>setImmediate(r));
 engine.resume(run.id);
 const result=await settled(engine,run.id);
 assert.equal(result.status,'completed',result.error);assert.equal(result.round,3);
 assert.equal(result.usage.searches,3);
});
test('uses the configured Pi provider through its real streaming adapter',async t=>{
 const data=temporary(t);let calls=0;
 const server=http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw),system=body.messages.find(m=>m.role==='system')?.content||'';
  const p=JSON.parse(body.messages.findLast(m=>m.role==='user').content);calls++;
  let answer;
  if(system.includes('"queries"'))answer={queries:['study'],gaps:[]};
  else if(system.includes('"claims"'))answer={claims:[{text:'The result was 42 units.',sourceId:'S1',quote}]};
  else if(system.includes('"accepted"'))answer={accepted:p.candidates.map(c=>c.id),gaps:[]};
  else if(system.includes('"assignments"'))answer={assignments:Object.fromEntries(p.sections.map(s=>[s.id,p.claims.map(c=>c.id)]))};
  else answer={checks:[]};
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const chunk=delta=>JSON.stringify({id:'fixture',object:'chat.completion.chunk',model:'model',choices:[{index:0,delta,finish_reason:null}]});
  res.write('data: '+chunk({role:'assistant',content:JSON.stringify(answer)})+'\n\n');
  res.end('data: '+JSON.stringify({id:'fixture',choices:[{index:0,delta:{},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>{server.closeAllConnections();server.close();});
 const pi=createPiProviders(data,{encrypt:s=>Buffer.from(s),decrypt:b=>b.toString()});
 pi.upsert({id:'p',name:'Fixture',api:'openai-completions',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1',models:[{id:'model'}]});
 const engine=createDeepResearch({data,findProject,providers:pi,search:{status:()=>({configured:true}),search:async()=>[{url:'https://example.org/study'}]},
  read:async url=>({finalUrl:url,title:'Study',text:quote+' More details about the study and its methods.'})});
 const run=engine.start({projectId:'a',question:'What was the result?',mode:'quick',model:'p/model'});
 const result=await settled(engine,run.id);
 assert.equal(result.status,'completed',result.error);assert.ok(calls>=5);assert.match(result.report,/\[S1\]/);
});
test('general research runs in the background with dedicated model roles',async t=>{
 const data=temporary(t),calls=[],completed=[];
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const models=['p/planner','p/researcher','p/verifier','p/writer'];
 const call=async({system,prompt,modelId})=>{
  calls.push(modelId);const p=JSON.parse(prompt);
  if(system.includes('"queries"')){await gate;return JSON.stringify({queries:['study'],gaps:[]});}
  if(system.includes('"claims"'))return JSON.stringify({claims:[{text:'The result was 42 units.',sourceId:'S1',quote}]});
  if(system.includes('"accepted"'))return JSON.stringify({accepted:p.candidates.map(c=>c.id),gaps:[]});
  if(system.includes('"assignments"'))return JSON.stringify({assignments:Object.fromEntries(p.sections.map(s=>[s.id,p.claims.map(c=>c.id)]))});
  return JSON.stringify({checks:[]});
 };
 const engine=fixture(data,{providers:{models:()=>models.map(id=>({id})),get:()=>({})},call,onComplete:r=>completed.push(r.id)});
 const agents={planner:models[0],researcher:models[1],verifier:models[2],writer:models[3]};
 assert.throws(()=>engine.start({question:'Test',mode:'quick',model:models[0],agentModels:{verifier:'missing'}}),/configured/);
 const run=engine.start({question:'General research',mode:'quick',model:models[0],agentModels:agents});
 assert.equal(engine.listAll()[0].status,'running');assert.equal(engine.listAll()[0].agent,'planner');
 release();const result=await settled(engine,run.id);
 assert.equal(result.status,'completed',result.error);assert.equal(result.projectId,null);
 assert.deepEqual(new Set(calls),new Set(models));assert.deepEqual(completed,[run.id]);
});
