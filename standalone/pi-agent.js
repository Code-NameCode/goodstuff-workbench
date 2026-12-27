import {createAgentStream} from '../server/agent-stream.mjs';
import {githubConnector} from '../server/github-connector.mjs';
import {githubAgentTools} from '../server/github-agent-tools.mjs';
import {androidProviderFetch} from './android-fetch.js';

// Standalone builds use the browser-compatible Pi agent core. The device has no
// project filesystem, so it only exposes conversation context to the model.
export async function runPiChat(connection,history,signal,onUpdate,services={}){
 const api=connection.api||(connection.provider==='anthropic'?'anthropic-messages':'openai-completions');
 const [{Agent},adapter]=await Promise.all([
  import('@earendil-works/pi-agent-core'),
  api==='anthropic-messages'
   ?import('@earendil-works/pi-ai/api/anthropic-messages')
   :import('@earendil-works/pi-ai/api/openai-completions')
 ]);
 const model={id:connection.model,name:connection.model,api,provider:connection.id,
  baseUrl:connection.base,reasoning:false,input:['text'],contextWindow:128000,maxTokens:4096,
  cost:{input:0,output:0,cacheRead:0,cacheWrite:0}};
 const prior=history.slice(0,-1).map(({role,content,referenceContext})=>{
  const text=content+(referenceContext||'');
  if(role==='user')return {role:'user',content:text,timestamp:Date.now()};
  return {role:'assistant',content:[{type:'text',text}],api,provider:connection.id,model:connection.model,
   usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}},
   stopReason:'stop',timestamp:Date.now()};
 });
 const tools=services.github?githubAgentTools((await import('typebox')).Type,githubConnector(services.github)):[];
 const agent=new Agent({initialState:{model,messages:prior,tools},
  streamFn:(m,context,options)=>adapter.streamSimple(m,context,{...options,apiKey:connection.key||'local',headers:connection.headers||{},...(connection.provider==='opencode-go'&&window.GoodstuffNetwork?{fetch:androidProviderFetch}:{})})});
 const output={text:''},stream=createAgentStream(output,'pi');
 const unsubscribe=agent.subscribe(event=>{if(stream.consume(event))onUpdate?.({content:output.text,events:output.events||[],parts:output.parts||[]});});
 const abort=()=>agent.abort();signal?.addEventListener('abort',abort,{once:true});
 try{
  if(signal?.aborted)throw signal.reason||Error('Request cancelled.');
  const last=history.at(-1);
  await agent.prompt(last.content+(last.referenceContext||''));
  const reply=agent.state.messages.findLast(m=>m.role==='assistant');
  if(reply?.stopReason==='error'||reply?.stopReason==='aborted')throw Error(reply.errorMessage||'The provider request stopped.');
  if(!output.text.trim())throw Error('The model returned no text.');
  stream.finish();onUpdate?.({content:output.text,events:output.events||[],parts:output.parts||[]});
  return output.text;
 }finally{signal?.removeEventListener('abort',abort);unsubscribe();}
}
