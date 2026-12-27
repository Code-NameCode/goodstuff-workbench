import path from 'node:path';
import {tabName,validateTabState,tabIcons} from './custom-tab-schema.mjs';

// Generation is optional. Templates remain usable without a configured provider.
export async function generateCustomTab(input,providers,data){
 const selected=providers.models()[0]?.id;
 if(!selected||!String(input.description||'').trim()||input.config!==undefined)return input;
 const slash=selected.indexOf('/'),provider=providers.get(selected.slice(0,slash));
 if(!provider)return input;
 let runtime;
 try{
  const {ModelRuntime}=await import('@earendil-works/pi-coding-agent');
  runtime=await ModelRuntime.create({modelsPath:null,authPath:path.join(data,'pi-runtime','auth.json'),refreshOnCreate:false});
  runtime.registerProvider(provider.id,{
   name:provider.name,baseUrl:provider.baseUrl,api:provider.api,apiKey:provider.apiKey||'local',headers:provider.headers,
   models:provider.models.map(m=>({...m,type:'chat',input:['text'],cost:{input:0,output:0,cacheRead:0,cacheWrite:0}}))
  });
  await runtime.setRuntimeApiKey(provider.id,provider.apiKey||'local');
  const model=runtime.getModel(provider.id,selected.slice(slash+1));
  if(!model)return input;
  const system='Generate a custom workspace tab from the request. Return only JSON with name, type, icon, and config. Use the requested type if provided. Types: todo config {"items":[{"id":"unique","text":"task","priority":"low|medium|high","status":"todo|in-progress|done"}]}; whiteboard config {"nodes":[{"id":"unique","type":"text|sticky|shape","text":"label","x":0,"y":0}],"edges":[{"id":"unique","from":"nodeId","to":"nodeId"}]}. Icons: '+tabIcons.join(', ')+'. Use only these registered types. Keep layouts concise.';
  const reply=await runtime.completeSimple(model,{systemPrompt:system,messages:[{role:'user',content:JSON.stringify({name:input.name,type:input.type,description:input.description,icon:input.icon}),timestamp:Date.now()}]},{maxTokens:3000,signal:AbortSignal.timeout(20000)});
  const raw=reply.content.filter(c=>c.type==='text').map(c=>c.text).join('');
  const parsed=JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g,''));
  const type=input.type||parsed.type;
  if(!['todo','whiteboard'].includes(type))return input;
  const config=validateTabState(type,parsed.config);
  return {...input,type,name:input.name||tabName(parsed.name),icon:input.icon||(tabIcons.includes(parsed.icon)?parsed.icon:undefined),config};
 }catch{return input;}
 finally{await runtime?.dispose();}
}
