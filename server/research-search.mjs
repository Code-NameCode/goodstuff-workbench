import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {entities} from './web-reference.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import {DOMParser} from '@xmldom/xmldom';

export function bingRssResults(xml){
 const text=String(xml);
 if(/<!DOCTYPE|<!ENTITY/i.test(text))throw permanent('Search returned an unsupported XML document.');
 let invalid=false;
 const doc=new DOMParser({errorHandler:{warning:()=>{invalid=true;},error:()=>{invalid=true;},fatalError:()=>{invalid=true;}}}).parseFromString(text,'text/xml');
 if(invalid||doc.documentElement?.tagName!=='rss'||!doc.getElementsByTagName('channel').length)throw permanent('Bing returned an unrecognized search response.');
 const results=[],seen=new Set();
 for(const item of Array.from(doc.getElementsByTagName('item'))){
  const value=tag=>item.getElementsByTagName(tag)[0]?.textContent?.trim()||'';
  try{
   const url=new URL(value('link'));url.hash='';
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password||seen.has(url.href))continue;
   seen.add(url.href);results.push({url:url.href,title:(value('title')||url.hostname).slice(0,250)});
   if(results.length===10)break;
  }catch{}
 }
 return results;
}

export function duckDuckGoResults(html){
 const results=[],seen=new Set();
 for(const match of String(html).matchAll(/<a\b([^>]*\bclass\s*=\s*["'][^"']*\bresult__a\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi)){
  const href=match[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if(!href)continue;
  try{
   let url=new URL(entities(href[1]??href[2]??href[3]),'https://html.duckduckgo.com');
   if(/(^|\.)duckduckgo\.com$/i.test(url.hostname)&&url.searchParams.has('uddg'))url=new URL(url.searchParams.get('uddg'));
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password||seen.has(url.href))continue;
   url.hash='';if(seen.has(url.href))continue;seen.add(url.href);
   const title=entities(match[2].replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
   results.push({url:url.href,title:(title||url.hostname).slice(0,250)});
   if(results.length===10)break;
  }catch{}
 }
 return results;
}
function permanent(message,code='SEARCH_PROVIDER_ERROR'){return Object.assign(Error(message),{nonRetryable:true,code});}
async function boundedText(response){
 if(Number(response.headers?.get?.('content-length')||0)>2_000_000)throw permanent('Search response is too large.');
 if(!response.body?.getReader)return (await response.text()).slice(0,2_000_000);
 const reader=response.body.getReader(),chunks=[];let length=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;
   if(length>2_000_000){await reader.cancel();throw permanent('Search response is too large.');}chunks.push(Buffer.from(value));}
 }finally{reader.releaseLock();}
 return Buffer.concat(chunks).toString('utf8');
}

export function createResearchSearch({data,storage=globalThis.workbenchSecretStorage,env=process.env,fetcher=fetch}){
 const file=path.join(data,'research-search.enc');
 const preference=path.join(data,'research-search-provider.json');
 let provider='bing';
 try{const p=JSON.parse(fs.readFileSync(preference,'utf8')).provider;if(['bing','duckduckgo','brave'].includes(p))provider=p;}catch{}
 const key=Buffer.from(env.WORKBENCH_VAULT_KEY||'','base64');
 const secure=!!storage||key.length===32;
 let saved='',locked=false;
 function encrypt(value){
  if(storage)return storage.encrypt(value);
  if(key.length!==32)throw Error('Secure storage is unavailable. Configure WORKBENCH_VAULT_KEY.');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  return Buffer.concat([iv,cipher.update(value,'utf8'),cipher.final(),cipher.getAuthTag()]);
 }
 function decrypt(bytes){
  if(storage)return storage.decrypt(bytes);
  const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
  cipher.setAuthTag(bytes.subarray(-16));return Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString('utf8');
 }
 if(fs.existsSync(file)){try{saved=decrypt(fs.readFileSync(file));}catch{locked=true;}}
 const credential=()=>env.BRAVE_SEARCH_API_KEY||saved;
 function status(selected=provider){return {provider:selected==='brave'?'Brave Search':selected==='bing'?'Bing RSS':'DuckDuckGo',selected,configured:['bing','duckduckgo'].includes(selected)||(selected==='brave'&&!!credential()),braveConfigured:!!credential(),secureStorage:secure&&!locked,environment:!!env.BRAVE_SEARCH_API_KEY,locked};}
 function select(value){
  if(!['bing','duckduckgo','brave'].includes(value))throw Error('Unknown search provider');
  if(value==='brave'&&!credential())throw Error('Configure a Brave Search API key first.');
  const tmp=preference+'.tmp';fs.writeFileSync(tmp,JSON.stringify({provider:value}),{mode:0o600});fs.renameSync(tmp,preference);provider=value;return status();
 }
 function configure(value){
  if(env.BRAVE_SEARCH_API_KEY)throw Error('Search key is managed by the environment.');
  if(!secure||locked)throw Error('Secure search storage is unavailable.');
  const next=String(value||'').trim();
  if(next&&(!/^[\x21-\x7e]+$/.test(next)||next.length>4096))throw Error('Invalid search API key');
  const tmp=file+'.tmp';fs.writeFileSync(tmp,encrypt(next),{mode:0o600});fs.renameSync(tmp,file);saved=next;
  return next?select('brave'):status();
 }
 let queue=Promise.resolve(),lastRequest=0;
 const cache=new Map();
 async function duckSearch(query,signal){
  const q=String(query).slice(0,400),cached=cache.get(q);
  if(cached&&Date.now()-cached.time<600000)return structuredClone(cached.results);
  // Serialize requests and space them out. Stop on blocking responses.
  const task=queue.catch(()=>{}).then(async()=>{
   signal?.throwIfAborted();
   const wait=Math.max(0,2500-(Date.now()-lastRequest));
   if(wait)await delay(wait,undefined,{signal});
   signal?.throwIfAborted();lastRequest=Date.now();
   const url=new URL('https://html.duckduckgo.com/html/');url.searchParams.set('q',q);
   const response=await fetcher(url,{headers:{Accept:'text/html','User-Agent':'Goodstuff-Work/1.0'},signal:AbortSignal.any([signal,AbortSignal.timeout(20000)].filter(Boolean))});
   if([403,429,202].includes(response.status))throw permanent('DuckDuckGo is limiting search requests. Select another search provider or try again later.','SEARCH_BLOCKED');
   if(!response.ok)throw Error('Search service returned HTTP '+response.status);
   const html=await boundedText(response);
   if(/anomaly-modal|challenge-form|automated requests|captcha/i.test(html))throw permanent('DuckDuckGo requested a verification challenge. Select another search provider or try again later.','SEARCH_BLOCKED');
   const results=duckDuckGoResults(html);
   if(!results.length&&!/no results|no more results|result--no-result/i.test(html))throw permanent('DuckDuckGo returned an unrecognized search page.');
   if(cache.size>=100)cache.delete(cache.keys().next().value);
   cache.set(q,{time:Date.now(),results});return structuredClone(results);
  });
  queue=task.then(()=>{},()=>{});return task;
 }
 async function bingSearch(query,signal){
  const q=String(query).slice(0,400),key='bing:'+q,cached=cache.get(key);
  if(cached&&Date.now()-cached.time<600000)return structuredClone(cached.results);
  const task=queue.catch(()=>{}).then(async()=>{
   signal?.throwIfAborted();
   const wait=Math.max(0,2500-(Date.now()-lastRequest));if(wait)await delay(wait,undefined,{signal});
   signal?.throwIfAborted();lastRequest=Date.now();
   const url=new URL('https://www.bing.com/search');url.searchParams.set('q',q);url.searchParams.set('format','rss');
   const response=await fetcher(url,{headers:{Accept:'application/rss+xml, application/xml, text/xml','User-Agent':'Goodstuff-Work/1.0'},signal:AbortSignal.any([signal,AbortSignal.timeout(20000)].filter(Boolean))});
   if([403,429,202].includes(response.status))throw permanent('Bing is limiting search requests. Select another search provider or try again later.','SEARCH_BLOCKED');
   if(!response.ok)throw Error('Bing search returned HTTP '+response.status);
   const body=await boundedText(response);
   if(/<html|captcha|challenge-form/i.test(body))throw permanent('Bing returned a verification page. Select another search provider or try again later.','SEARCH_BLOCKED');
   const results=bingRssResults(body);
   if(cache.size>=100)cache.delete(cache.keys().next().value);
   cache.set(key,{time:Date.now(),results});return structuredClone(results);
  });
  queue=task.then(()=>{},()=>{});return task;
 }
 async function search(query,signal,selected=provider){
  if(selected==='bing')return bingSearch(query,signal);
  if(selected==='duckduckgo')return duckSearch(query,signal);
  if(selected!=='brave')throw Error('Unknown search provider');
  if(!credential())throw Error('Configure a Brave Search API key in Deep Research settings.');
  const url=new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q',String(query).slice(0,400));url.searchParams.set('count','10');url.searchParams.set('text_decorations','false');
  const response=await fetcher(url,{headers:{Accept:'application/json','X-Subscription-Token':credential()},signal:AbortSignal.any([signal,AbortSignal.timeout(20000)].filter(Boolean))});
  if([403,429].includes(response.status))throw permanent('Brave Search rejected or limited requests. Check its key and quota.','SEARCH_BLOCKED');
  if(!response.ok)throw Error('Search service returned HTTP '+response.status);
  const body=await response.json();
  return (body.web?.results||[]).filter(r=>typeof r.url==='string'&&/^https?:\/\//i.test(r.url)).slice(0,10).map(r=>({url:r.url,title:String(r.title||r.url).slice(0,250)}));
 }
 return {status,configure,select,search};
}
