import test from 'node:test';
import assert from 'node:assert/strict';

test('Mistral model cards retain chat models and their context limits',async()=>{
 const models=await discoverProviderModels({baseUrl:'https://api.mistral.ai/v1',apiKey:'fixture'},async()=>({ok:true,json:async()=>({data:[
  {id:'mistral-small',type:'base',max_context_length:32000,capabilities:{completion_chat:true,reasoning:true}},
  {id:'custom',type:'fine-tuned',capabilities:{completion_chat:true}},
  {id:'classifier',type:'fine-tuned',capabilities:{completion_chat:false}}
 ]})}));
 assert.deepEqual(models.filter(m=>!m.unavailable).map(m=>m.id),['custom','mistral-small']);
 assert.equal(models.find(m=>m.id==='classifier').unavailable,true);
 assert.equal(models.find(m=>m.id==='mistral-small').contextWindow,32000);assert.equal(models.find(m=>m.id==='mistral-small').reasoning,true);
});
import {discoverProviderModels,openCodeGoBase,openCodeGoModels} from '../server/provider-models.mjs';
import {providerPresets} from '../server/pi-providers.mjs';
import {presets,discoverDraftModels} from '../standalone/providers.js';

test('OpenCode Go preset discovers chat models with metadata',async()=>{
 assert.equal(providerPresets.find(p=>p.id==='opencode-go').baseUrl,openCodeGoBase);
 assert.equal(presets.find(p=>p.id==='opencode-go').base,openCodeGoBase);
 let request;
 const models=await discoverProviderModels({baseUrl:openCodeGoBase,apiKey:'fixture'},async(url,options)=>{
  request={url,options};return Response.json({data:[
   {id:'example',name:'Example',type:'chat',limit:{context:100000,output:8000},capabilities:{reasoning:{supported:true}}},
   {id:'example',type:'chat'},{id:'embed',type:'embedding'}]});
 });
 assert.equal(request.url,openCodeGoModels);
 assert.equal(request.options.headers.Authorization,'Bearer fixture');
 assert.equal(request.options.redirect,'error');
 assert.deepEqual(models,[{id:'example',name:'Example',contextWindow:100000,maxTokens:8000,reasoning:true}]);
});

test('Google and Anthropic model discovery use their authentication headers',async()=>{
 for(const [api,header] of [['google-generative-ai','x-goog-api-key'],['anthropic-messages','x-api-key']]){
  const models=await discoverProviderModels({baseUrl:'https://example.com/v1',api,apiKey:'fixture'},async(url,options)=>{
   assert.equal(options.headers[header],'fixture');
   return Response.json({models:[{name:'models/example',supportedGenerationMethods:['generateContent']}]});
  });
  assert.equal(models[0].id,'example');
 }
 await assert.rejects(discoverProviderModels({baseUrl:'http://example.com'},async()=>Response.json({})));
});
