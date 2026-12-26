export const presets=[
 {id:'openrouter',name:'OpenRouter',base:'https://openrouter.ai/api/v1'},
 {id:'openai',name:'OpenAI',base:'https://api.openai.com/v1'},
 {id:'anthropic',name:'Anthropic',base:'https://api.anthropic.com/v1'},
 {id:'google',name:'Google Gemini',base:'https://generativelanguage.googleapis.com/v1beta/openai'},
 {id:'deepseek',name:'DeepSeek',base:'https://api.deepseek.com/v1'},
 {id:'groq',name:'Groq',base:'https://api.groq.com/openai/v1'},
 {id:'mistral',name:'Mistral',base:'https://api.mistral.ai/v1'},
 {id:'xai',name:'xAI',base:'https://api.x.ai/v1'},
 {id:'custom',name:'Custom OpenAI-compatible endpoint'},
];

export function endpoint(value){
 let url;
 try{url=new URL(value.trim());}catch{throw Error('Enter the full provider API URL.');}
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if((url.protocol!=='https:'&&!(local&&url.protocol==='http:'))||url.username||url.password||url.search||url.hash){
  throw Error('Use an HTTPS API URL without credentials or query parameters. HTTP works only for loopback addresses.');
 }
 return url.href.replace(/\/+$/,'');
}

export function connectionFrom(form,existing){
 const fixed=presets.find(item=>item.id===form.provider);
 if(!fixed)throw Error('Choose a provider.');
 const base=endpoint(fixed.base||form.base);
 const sameEndpoint=existing?.provider===form.provider&&existing.base===base;
 const key=form.key.trim()||(sameEndpoint?existing.key:'');
 if(fixed.id!=='custom'&&!key)throw Error('Enter your provider API key.');
 if(key&&(!/^[\x21-\x7e]+$/.test(key)||key.length>4096))throw Error('The API key contains invalid characters.');
 const model=form.model.trim();
 if(model.length>180||/[\u0000-\u001f\u007f]/.test(model))throw Error('Enter a valid model ID.');
 const name=(form.name.trim()||fixed.name).slice(0,80);
 return {id:existing?.id||crypto.randomUUID(),provider:fixed.id,name,base,key,model};
}

async function jsonRequest(url,{method='GET',headers={},data,signal}={}){
 let result;
 try{
  result=await fetch(url,{method,headers,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal,body:data===undefined?undefined:JSON.stringify(data)});
 }catch(error){
  if(signal?.aborted)throw error;
  throw Error('Could not reach the provider. Check the API URL, your network, and whether the provider allows direct requests from this app.');
 }
 if(!result.ok){
  if(result.status===401||result.status===403)throw Error(`Provider access was denied (HTTP ${result.status}). Check the key and its permissions.`);
  if(result.status===429)throw Error('The provider is rate limiting requests or the account has reached its quota.');
  throw Error(`The provider returned HTTP ${result.status}. Check the endpoint and model ID.`);
 }
 try{return await result.json();}catch{throw Error('The provider did not return a JSON response.');}
}

function headersFor({provider,key}){
 if(provider==='anthropic')return {'x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
 return key?{Authorization:`Bearer ${key}`}:{};
}

export async function listModels(connection){
 const signal=AbortSignal.timeout(12000);
 const headers=headersFor(connection);
 if(connection.provider==='openrouter')await jsonRequest(connection.base+'/key',{headers,signal});
 const body=await jsonRequest(connection.base+'/models',{headers,signal});
 if(!Array.isArray(body.data))throw Error('This endpoint did not return a model list. Enter the model ID manually.');
 const ids=body.data.map(model=>model?.id??model?.name).filter(id=>typeof id==='string'&&id.length<=180);
 return [...new Set(ids)].sort((a,b)=>a.localeCompare(b));
}

export async function completeChat(connection,messages,signal){
 const anthropic=connection.provider==='anthropic';
 const latest=messages.map(({role,content})=>({role,content}));
 const data={model:connection.model,messages:latest,...(anthropic?{max_tokens:4096}:{})};
 const result=await jsonRequest(connection.base+(anthropic?'/messages':'/chat/completions'),{
  method:'POST',headers:{'Content-Type':'application/json',...headersFor(connection)},data,signal,
 });
 const text=anthropic?result.content?.filter(part=>part.type==='text').map(part=>part.text).join('\n'):result.choices?.[0]?.message?.content;
 if(typeof text!=='string'||!text.trim())throw Error('The model returned no text. Choose a model that supports text chat.');
 return text;
}

export async function publicCatalog(){
 const result=await jsonRequest('https://models.dev/api.json',{signal:AbortSignal.timeout(15000)});
 return Object.entries(result).flatMap(([id,provider])=>typeof provider?.name==='string'? [{id,name:provider.name}]:[]).sort((a,b)=>a.name.localeCompare(b.name));
}

const oauthKey='wb-standalone-openrouter-pkce';
const base64Url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

export async function startOpenRouterLogin(){
 const verifier=base64Url(crypto.getRandomValues(new Uint8Array(32)));
 const state=base64Url(crypto.getRandomValues(new Uint8Array(32)));
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
 const callback=new URL('index.html',location.href);
 callback.searchParams.set('state',state);
 sessionStorage.setItem(oauthKey,JSON.stringify({verifier,state,expires:Date.now()+600000}));
 const login=new URL('https://openrouter.ai/auth');
 login.search=new URLSearchParams({callback_url:callback.href,code_challenge:base64Url(new Uint8Array(digest)),code_challenge_method:'S256'}).toString();
 location.assign(login.href);
}

export async function finishOpenRouterLogin(){
 const url=new URL(location.href);
 const code=url.searchParams.get('code');
 if(!code)return null;
 const state=url.searchParams.get('state');
 url.searchParams.delete('code');url.searchParams.delete('state');
 history.replaceState(null,'',url);
 const pending=JSON.parse(sessionStorage.getItem(oauthKey)||'null');
 sessionStorage.removeItem(oauthKey);
 if(!pending||state!==pending.state||Date.now()>pending.expires)throw Error('OpenRouter sign-in expired. Start the connection again.');
 const result=await jsonRequest('https://openrouter.ai/api/v1/auth/keys',{
  method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),
  data:{code,code_verifier:pending.verifier,code_challenge_method:'S256'},
 });
 if(typeof result.key!=='string'||!result.key)throw Error('OpenRouter did not return an API key.');
 return result.key;
}
