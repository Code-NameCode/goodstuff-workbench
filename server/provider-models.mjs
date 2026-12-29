export const openCodeGoBase='https://opencode.ai/inference/go/openai/v1';
export const openCodeGoModels='https://opencode.ai/inference/go/v1/models';
export const maxProviderModels=10000;
export const validModelId=id=>typeof id==='string'&&id.length>0&&id.length<=256&&!/[\s\x00-\x1f\x7f]/.test(id);

function baseUrl(raw){
 let u;try{u=new URL(raw);}catch{throw Error('Enter a valid API base URL.');}
 const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
 if((u.protocol!=='https:'&&!(local&&u.protocol==='http:'))||u.username||u.password||u.search||u.hash)throw Error('Use HTTPS or a loopback HTTP URL.');
 return u.href.replace(/\/+$/,'');
}
export async function discoverProviderModels({baseUrl:raw,api='openai-completions',apiKey='',headers={}},fetcher=fetch){
 const base=baseUrl(raw),go=base===openCodeGoBase;
 const requestHeaders={Accept:'application/json',...headers};
 let url=go?openCodeGoModels:base+'/models';
 if(api==='anthropic-messages'){
  if(apiKey)requestHeaders['x-api-key']=apiKey;
  requestHeaders['anthropic-version']='2023-06-01';
  if(typeof window!=='undefined')requestHeaders['anthropic-dangerous-direct-browser-access']='true';
 }else if(api==='google-generative-ai'){
  if(apiKey)requestHeaders['x-goog-api-key']=apiKey;
 }else if(apiKey)requestHeaders.Authorization='Bearer '+apiKey;
 const rows=[],visited=new Set();
 for(let page=0;page<100;page++){
  if(visited.has(url))throw Error('The model endpoint repeated a page.');
  visited.add(url);
  let response;
  try{response=await fetcher(url,{headers:requestHeaders,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)});}
  catch{throw Error('Could not reach the model list endpoint. Check the URL and network.');}
  if(!response.ok)throw Error('Model discovery returned HTTP '+response.status+'. Check the API key and permissions.');
  let body;try{body=await response.json();}catch{throw Error('The model endpoint did not return JSON.');}
  const batch=Array.isArray(body.data)?body.data:Array.isArray(body.models)?body.models:Array.isArray(body)?body:null;
  if(!batch)throw Error('The endpoint did not return a model list.');
  rows.push(...batch);
  if(rows.length>maxProviderModels*2)throw Error('The model endpoint returned too many entries.');
  const token=body.nextPageToken||(body.has_more?body.last_id:null);
  if(!token)break;
  if(page===99)throw Error('The model endpoint returned too many pages.');
  const next=new URL(go?openCodeGoModels:base+'/models');
  next.searchParams.set(body.nextPageToken?'pageToken':'after_id',String(token));
  url=next.href;
 }
 const seen=new Set();
 const models=rows.flatMap(m=>{
  const mistral=new URL(base).hostname==='api.mistral.ai';
  if(!m||m.type&& !['chat','text','language'].includes(m.type)&&!(mistral&&['base','fine-tuned'].includes(m.type)))return [];
  if(m.supportedGenerationMethods&&!m.supportedGenerationMethods.includes('generateContent'))return [];
  const id=String(m.id||m.name||'').replace(/^models\//,'');
  if(!validModelId(id)||seen.has(id))return [];
  seen.add(id);
  const context=Number(m.limit?.context||m.inputTokenLimit||m.context_window||(mistral&&m.max_context_length)||128000);
  const output=Number(m.limit?.output||m.outputTokenLimit||8192);
  const contextWindow=Number.isSafeInteger(context)&&context>0&&context<=10000000?context:128000;
  const maxTokens=Number.isSafeInteger(output)&&output>0?Math.min(output,contextWindow):Math.min(8192,contextWindow);
  return [{id,name:String(m.display_name||m.displayName||m.name||id).slice(0,180),...(mistral&&m.capabilities?.completion_chat===false?{unavailable:true}:{}),contextWindow,maxTokens,
   reasoning:!!(m.capabilities?.reasoning?.supported||m.capabilities?.reasoning===true||m.reasoning||m.thinking)}];
 }).sort((a,b)=>a.id.localeCompare(b.id));
 if(models.length>maxProviderModels)throw Error('The provider returned more than '+maxProviderModels+' chat models.');
 return models;
}
