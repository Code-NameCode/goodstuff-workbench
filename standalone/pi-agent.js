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
  baseUrl:connection.base,reasoning:false,input:['text','image'],contextWindow:128000,maxTokens:4096,
  cost:{input:0,output:0,cacheRead:0,cacheWrite:0}};
 const prior=history.slice(0,-1).map(({role,content,referenceContext,images})=>{
  const text=content+(referenceContext||'');
  if(role==='user')return {role:'user',content:images?.length?[{type:'text',text},...images]:text,timestamp:Date.now()};
  return {role:'assistant',content:[{type:'text',text}],api,provider:connection.id,model:connection.model,
   usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}},
   stopReason:'stop',timestamp:Date.now()};
 });
 const {Type}=await import('typebox');
 const tools=!services.textOnly&&services.github?githubAgentTools(Type,githubConnector(services.github)):[];
 if(services.seo)tools.push({name:'inspect_public_page',label:'Inspect public page',
  description:'Inspect public HTML, robots.txt or sitemap after the user chooses a tier. Cross-origin restrictions may prevent access.',
  parameters:Type.Object({url:Type.String()}),
  execute:async(_id,args,signal)=>{
   const url=new URL(args.url);
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password||/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(url.hostname))throw Error('Use a public HTTP URL');
   const response=await fetch(url,{credentials:'omit',signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(15000)])});
   const reader=response.body?.getReader(),decoder=new TextDecoder();let body='',size=0;
   if(reader)try{while(size<1000000){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;body+=decoder.decode(part.value,{stream:true});}}finally{await reader.cancel().catch(()=>{});}
   const doc=new DOMParser().parseFromString(body,'text/html');
   const result={url:response.url,status:response.status,bytes:size,truncated:size>=1000000,title:doc.title,
    canonical:doc.querySelector('link[rel=canonical]')?.getAttribute('href'),
    meta:[...doc.querySelectorAll('meta[name]')].slice(0,60).map(e=>({name:e.name,content:e.content})),
    headings:[...doc.querySelectorAll('h1,h2,h3')].slice(0,80).map(e=>({level:e.tagName,text:e.textContent})),
    links:[...doc.querySelectorAll('a[href]')].slice(0,150).map(e=>{try{return new URL(e.getAttribute('href'),response.url).href;}catch{return '';}}),
    images:[...doc.querySelectorAll('img')].slice(0,100).map(e=>({src:e.getAttribute('src'),alt:e.getAttribute('alt')})),
    jsonLd:[...doc.querySelectorAll('script[type="application/ld+json"]')].slice(0,10).map(e=>e.textContent.slice(0,12000))};
   if(!/html/i.test(response.headers.get('content-type')||''))result.text=body.slice(0,30000);
   return {content:[{type:'text',text:JSON.stringify(result)}],details:{}};
  }});
 const streamFn=(m,context,options)=>adapter.streamSimple(m,context,{...options,apiKey:connection.key||'local',headers:connection.headers||{},...(connection.provider==='opencode-go'&&window.GoodstuffNetwork?{fetch:androidProviderFetch}:{})});
 let count=0,active=0;
 if(!services.textOnly)tools.push({name:'delegate_research',label:'Subagent research',description:'Ask a read-only reviewer to analyze supplied context. Apply changes yourself.',
  parameters:Type.Object({task:Type.String(),context:Type.String()}),
  execute:async(_id,args,toolSignal)=>{
   if(count>=8||active>=3||args.task.length>8000||args.context.length>24000)throw Error('Subagent budget exceeded');
   count++;active++;
   const child=new Agent({initialState:{model,messages:[],tools:[]},streamFn});
   const timeout=setTimeout(()=>child.abort(),120000),abort=()=>child.abort();
   signal?.addEventListener('abort',abort,{once:true});toolSignal?.addEventListener('abort',abort,{once:true});
   try{
    if(signal?.aborted||toolSignal?.aborted)throw Error('Subagent cancelled');
    await child.prompt('You are a read-only reviewer. Use only the supplied context. Report findings and uncertainty.\nTask: '+args.task+'\nContext: '+args.context);
    const reply=child.state.messages.findLast(m=>m.role==='assistant');
    if(reply?.stopReason==='error'||reply?.stopReason==='aborted')throw Error(reply.errorMessage||'Subagent stopped');
    const text=(reply?.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n').slice(0,64000);
    if(!text)throw Error('Subagent returned no findings');
    return {content:[{type:'text',text}],details:{}};
   }finally{clearTimeout(timeout);active--;signal?.removeEventListener('abort',abort);toolSignal?.removeEventListener('abort',abort);}
  }});
 const agent=new Agent({initialState:{model,messages:prior,tools,systemPrompt:services.instructions||''},streamFn});
 const output={text:''},stream=createAgentStream(output,'pi');
 const unsubscribe=agent.subscribe(event=>{if(stream.consume(event))onUpdate?.({content:output.text,events:output.events||[],parts:output.parts||[]});});
 const abort=()=>agent.abort();signal?.addEventListener('abort',abort,{once:true});
 try{
  if(signal?.aborted)throw signal.reason||Error('Request cancelled.');
  const last=history.at(-1);
  await agent.prompt(last.content+(last.referenceContext||'')+(services.recall||''),last.images);
  const reply=agent.state.messages.findLast(m=>m.role==='assistant');
  if(reply?.stopReason==='error'||reply?.stopReason==='aborted')throw Error(reply.errorMessage||'The provider request stopped.');
  if(!output.text.trim())throw Error('The model returned no text.');
  stream.finish();onUpdate?.({content:output.text,events:output.events||[],parts:output.parts||[]});
  return output.text;
 }finally{signal?.removeEventListener('abort',abort);unsubscribe();}
}
