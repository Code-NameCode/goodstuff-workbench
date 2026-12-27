import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {discoverProviderModels,openCodeGoBase,maxProviderModels,validModelId} from './provider-models.mjs';

export const providerPresets=[
 {id:'openai',name:'OpenAI',api:'openai-completions',baseUrl:'https://api.openai.com/v1'},
 {id:'anthropic',name:'Anthropic',api:'anthropic-messages',baseUrl:'https://api.anthropic.com/v1'},
 {id:'google',name:'Google',api:'google-generative-ai',baseUrl:'https://generativelanguage.googleapis.com/v1beta'},
 {id:'mistral',name:'Mistral',api:'openai-completions',baseUrl:'https://api.mistral.ai/v1'},
 {id:'zai',name:'Z.ai',api:'openai-completions',baseUrl:'https://api.z.ai/api/paas/v4'},
 {id:'zai-coding',name:'Z.ai Coding Plan',api:'openai-completions',baseUrl:'https://api.z.ai/api/coding/paas/v4'},
 {id:'opencode',name:'OpenCode',api:'openai-completions',baseUrl:'https://opencode.ai/zen/v1'},
 {id:'opencode-go',name:'OpenCode Go',api:'openai-completions',baseUrl:openCodeGoBase},
 {id:'ollama',name:'Ollama',api:'openai-completions',baseUrl:'http://localhost:11434/v1'},
 {id:'custom',name:'Custom',api:'openai-completions',baseUrl:''}
];
const apis=['openai-completions','openai-responses','anthropic-messages','google-generative-ai','mistral-conversations'];
function endpoint(raw){
 let url;try{url=new URL(raw);}catch{throw Error('Enter a valid API base URL.');}
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if((url.protocol!=='https:'&&!(local&&url.protocol==='http:'))||url.username||url.password||url.search||url.hash)throw Error('Use HTTPS or a loopback HTTP URL without credentials, query or fragment.');
 return url.href.replace(/\/+$/,'');
}
export function createPiProviders(data,storage=globalThis.workbenchSecretStorage){
 const file=path.join(data,'pi-providers.enc');
 const key=process.env.WORKBENCH_VAULT_KEY?Buffer.from(process.env.WORKBENCH_VAULT_KEY,'base64'):null;
 const available=!!storage||key?.length===32;
 function encrypt(text){
  if(storage)return storage.encrypt(text);
  if(key?.length!==32)throw Error('Secure storage is unavailable. Use the desktop app or configure WORKBENCH_VAULT_KEY.');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  return Buffer.concat([iv,cipher.update(text,'utf8'),cipher.final(),cipher.getAuthTag()]);
 }
 function decrypt(bytes){
  if(storage)return storage.decrypt(bytes);
  const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString('utf8');
 }
 let records=[],locked=false;
 if(fs.existsSync(file)){try{records=JSON.parse(decrypt(fs.readFileSync(file)));if(!Array.isArray(records))throw Error();}catch{locked=true;}}
 function save(next){
  if(!available||locked)throw Error(locked?'The provider vault could not be unlocked.':'Secure storage is unavailable. Use the desktop app or configure WORKBENCH_VAULT_KEY.');
  const tmp=file+'.tmp';fs.writeFileSync(tmp,encrypt(JSON.stringify(next)),{mode:0o600});fs.renameSync(tmp,file);records=next;
 }
 const publicRecord=p=>({id:p.id,name:p.name,api:p.api,baseUrl:p.baseUrl,enabled:p.enabled,models:p.models,hasKey:!!p.apiKey,headerNames:Object.keys(p.headers||{})});
 function upsert(input,existingId){
  const old=existingId?records.find(p=>p.id===existingId):null;
  if(existingId&&!old)throw Error('Provider not found.');
  const id=old?.id||String(input.id||'').trim();
  if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(id)||!old&&records.some(p=>p.id===id))throw Error('Enter a unique provider ID using letters, numbers, dots, dashes or underscores.');
  const name=String(input.name||'').trim().slice(0,100);if(!name)throw Error('Enter a provider name.');
  const baseUrl=endpoint(input.baseUrl),api=String(input.api||'');
  if(!apis.includes(api))throw Error('Choose a supported API protocol.');
  const changedEndpoint=old&&old.baseUrl!==baseUrl;
  if(changedEndpoint&&(old.apiKey||Object.keys(old.headers||{}).length)&&!input.apiKey&&!input.clearCredentials&&!input.headers)throw Error('Re-enter credentials or clear them when changing the endpoint.');
  const apiKey=String(input.apiKey||'').trim()||(input.clearCredentials||changedEndpoint?'':old?.apiKey||'');
  if(apiKey.length>4096||/[\r\n\x00]/.test(apiKey))throw Error('Invalid API key.');
  let headers=input.clearCredentials||changedEndpoint?{}:old?.headers||{};
  if(input.headers!==undefined){
   if(!input.headers||typeof input.headers!=='object'||Array.isArray(input.headers))throw Error('Headers must be a JSON object.');
   headers={};
   for(const [k,v] of Object.entries(input.headers)){
    if(!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(k)||typeof v!=='string'||v.length>4096||/[\r\n\x00]/.test(v)||['host','content-length','connection'].includes(k.toLowerCase()))throw Error('Invalid custom header.');
    headers[k]=v;
   }
  }
  if(!Array.isArray(input.models)||!input.models.length)throw Error('Add at least one model ID.');
  if(input.models.length>maxProviderModels)throw Error('A provider can contain up to '+maxProviderModels+' models.');
  const seen=new Set(),models=input.models.map(m=>{
   const id=String(m.id||'').trim();
   if(!validModelId(id)||seen.has(id))throw Error('Model IDs must be valid and unique.');
   seen.add(id);
   const contextWindow=Number(m.contextWindow||128000),maxTokens=Number(m.maxTokens||8192);
   if(!Number.isSafeInteger(contextWindow)||!Number.isSafeInteger(maxTokens)||maxTokens<1||contextWindow<maxTokens||contextWindow>10000000)throw Error('Invalid model token limits.');
   return {id,name:String(m.name||id).slice(0,180),contextWindow,maxTokens,reasoning:!!m.reasoning};
  });
  const record={id,name,api,baseUrl,apiKey,headers,models,enabled:input.enabled!==false};
  save(old?records.map(p=>p.id===id?record:p):[...records,record]);return publicRecord(record);
 }
 return {
  list:()=>({providers:records.map(publicRecord),presets:providerPresets,apis,secureStorage:available&&!locked}),
  upsert,
  async discover(input){
   const baseUrl=endpoint(input.baseUrl),api=String(input.api||'');
   if(!apis.includes(api))throw Error('Choose a supported API protocol.');
   const old=records.find(p=>p.id===input.existingId);
   const same=old&&old.baseUrl===baseUrl&&old.api===api;
   const apiKey=String(input.apiKey||'').trim()||(same&&!input.clearCredentials?old.apiKey:'');
   if(apiKey.length>4096||/[\r\n\x00]/.test(apiKey))throw Error('Invalid API key.');
   let headers=same&&!input.clearCredentials?old.headers:{};
   if(input.headers!==undefined){
    if(!input.headers||typeof input.headers!=='object'||Array.isArray(input.headers))throw Error('Headers must be a JSON object.');
    headers={};
    for(const [k,v] of Object.entries(input.headers)){
     if(!/^[A-Za-z0-9-]+$/.test(k)||typeof v!=='string'||v.length>4096||/[\r\n\x00]/.test(v)||['host','content-length','connection'].includes(k.toLowerCase()))throw Error('Invalid custom header.');
     headers[k]=v;
    }
   }
   return discoverProviderModels({baseUrl,api,apiKey,headers});
  },
  remove(id){if(!records.some(p=>p.id===id))throw Error('Provider not found.');save(records.filter(p=>p.id!==id));},
  get(id){return records.find(p=>p.id===id&&p.enabled);},
  models(){return records.filter(p=>p.enabled).flatMap(p=>p.models.map(m=>({id:p.id+'/'+m.id,label:p.name+' · '+m.name})));},
 };
}
