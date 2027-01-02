import http from 'node:http';
import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {BlockList,isIP} from 'node:net';

const blocked=new BlockList(),global6=new BlockList();
for(const [ip,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]])blocked.addSubnet(ip,bits,'ipv4');
global6.addSubnet('2000::',3,'ipv6');
for(const [ip,bits] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]])blocked.addSubnet(ip,bits,'ipv6');
export function publicAddress(address){
 const family=isIP(address);
 return family===4?!blocked.check(address,'ipv4'):family===6&&global6.check(address,'ipv6')&&!blocked.check(address,'ipv6');
}
export function entities(s){
 const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
 return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
  if(key[0]!=='#')return named[key.toLowerCase()]??all;
  const n=key[1]?.toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
  return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):all;
 });
}
export function extractReference(body,contentType='text/plain'){
 if(/html|xhtml/i.test(contentType)||/^\s*<!doctype html|^\s*<html/i.test(body)){
  const title=entities((body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'').replace(/<[^>]+>/g,'')).trim();
  const text=entities(body.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
   .replace(/<\/(p|div|section|article|li|h[1-6]|tr|pre|blockquote)>|<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,' '))
   .replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  const meta={};
  for(const tag of body.match(/<meta\b[^>]*>/gi)||[]){
   const attrs={};
   for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[m[1].toLowerCase()]=entities(m[2]??m[3]??m[4]);
   const key=(attrs.property||attrs.name||'').toLowerCase(),value=(attrs.content||'').trim();
   if(value&&['og:site_name','article:published_time','datepublished','date'].includes(key))meta[key]??=value;
  }
  const publisher=meta['og:site_name'],published=meta['article:published_time']||meta.datepublished||meta.date;
  return {title,text:text.slice(0,60000),...(publisher?{publisher}:{}),...(published&&/^\d{4}-\d{2}-\d{2}/.test(published)?{published:published.slice(0,10)}:{})};
 }
 return {title:'',text:body.trim().slice(0,60000)};
}

// Parse downloaded HTML without executing scripts or loading subresources.
// Keep the original metadata and use the existing extractor for non-articles.
let readabilityModules;
export async function extractReadableReference(body,contentType='text/plain',url){
 const fallback=extractReference(body,contentType);
 if(!/html|xhtml/i.test(contentType)&&!/^\s*<!doctype html|^\s*<html/i.test(body))return fallback;
 try{
  readabilityModules??=Promise.all([import('jsdom'),import('@mozilla/readability')]);
  const [{JSDOM,VirtualConsole},{Readability}]=await readabilityModules;
  const dom=new JSDOM(body,{url,virtualConsole:new VirtualConsole()});
  try{
   const article=new Readability(dom.window.document,{charThreshold:100}).parse();
   const text=article?.content?extractReference(article.content,'text/html').text:'';
   if(!text||text.length<80)return fallback;
   return {...fallback,title:article.title||fallback.title,text:text.slice(0,60000)};
  }finally{dom.window.close();}
 }catch{return fallback;}
}
async function get(url,signal){
 const u=new URL(url);
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port&&!['80','443'].includes(u.port))throw Error('Unsupported URL or port');
 const host=u.hostname.replace(/^\[|\]$/g,'');
 const addresses=isIP(host)?[{address:host,family:isIP(host)}]:await lookup(host,{all:true});
 if(!addresses.length||addresses.some(a=>!publicAddress(a.address)))throw Error('Private or local addresses require the browser');
 const chosen=addresses[0];
 return new Promise((resolve,reject)=>{
  const req=(u.protocol==='https:'?https:http).request(u,{signal,headers:{'User-Agent':'Goodstuff-Work/1.0',Accept:'text/html,text/plain,application/json,application/pdf;q=0.8,*/*;q=0.1'},
   lookup:(_host,options,cb)=>options?.all?cb(null,[chosen]):cb(null,chosen.address,chosen.family)},resolve);
  req.once('error',reject);req.end();
 });
}

// Bounded, public-only inspection for SEO audits. Redirects are checked at each hop.
export async function inspectPublicPage(url,externalSignal){
 const signal=externalSignal?AbortSignal.any([externalSignal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000);
 let current=url;const redirects=[];
 for(let i=0;i<=4;i++){
  const response=await get(current,signal),status=response.statusCode||0;
  if(status>=300&&status<400&&response.headers.location){
   response.destroy();const target=new URL(response.headers.location,current).href;
   redirects.push({url:current,status,target});current=target;continue;
  }
  const contentType=String(response.headers['content-type']||'');
  if(!/text\/|xml|json|javascript/i.test(contentType)){response.destroy();return {url:current,status,redirects,contentType};}
  const chunks=[];let size=0;
  for await(const chunk of response){size+=chunk.length;if(size>1_000_000){response.destroy();throw Error('Page exceeds 1 MB inspection limit');}chunks.push(chunk);}
  const body=Buffer.concat(chunks).toString('utf8');
  const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),entities(m[2]??m[3]??m[4])]));
  const links=[];
  for(const tag of body.match(/<a\b[^>]*>/gi)||[]){
   const href=attrs(tag).href;if(!href)continue;
   try{const dest=new URL(href,current);if(['http:','https:'].includes(dest.protocol))links.push(dest.href);}catch{}
   if(links.length>=150)break;
  }
  return {url:current,status,redirects,contentType,bytes:size,robotsHeader:response.headers['x-robots-tag'],
   title:entities(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'').trim(),
   meta:(body.match(/<meta\b[^>]*>/gi)||[]).map(attrs).filter(a=>a.name||a.property).slice(0,80),
   canonical:(body.match(/<link\b[^>]*>/gi)||[]).map(attrs).find(a=>a.rel?.toLowerCase()==='canonical')?.href,
   headings:[...body.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].slice(0,80).map(m=>({level:Number(m[1]),text:entities(m[2].replace(/<[^>]*>/g,' ')).trim()})),
   images:(body.match(/<img\b[^>]*>/gi)||[]).slice(0,100).map(attrs),
   jsonLd:[...body.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].slice(0,10).map(m=>m[1].slice(0,12000)),
   links:[...new Set(links)],text:extractReference(body,contentType).text.slice(0,/xml|text\/plain/i.test(contentType)?30000:12000)};
 }
 throw Error('Too many redirects');
}
export async function readPublicLink(url,externalSignal){
 const signal=externalSignal?AbortSignal.any([externalSignal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000);
 let current=url;
 for(let redirect=0;redirect<=4;redirect++){
  const response=await get(current,signal),status=response.statusCode||0;
  if(status>=300&&status<400&&response.headers.location){response.destroy();current=new URL(response.headers.location,current).href;continue;}
  if(status<200||status>=300){response.destroy();throw Error('HTTP '+status);}
  const type=String(response.headers['content-type']||'').split(';')[0].toLowerCase();
  if(!/^(text\/|application\/(json|[^;]+\+json|xml|[^;]+\+xml|pdf|javascript)|$)/.test(type)){response.destroy();throw Error('This link contains non-text content');}
  const chunks=[];let size=0;
  for await(const chunk of response){size+=chunk.length;if(size>4_000_000){response.destroy();throw Error('Linked document exceeds 4 MB');}chunks.push(chunk);}
  const bytes=Buffer.concat(chunks);
  if(type==='application/pdf'||bytes.subarray(0,5).toString()==='%PDF-'){
   const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs');
   const doc=await pdf.getDocument({data:new Uint8Array(bytes),useSystemFonts:true,isEvalSupported:false}).promise;
   try{const pages=[];for(let n=1;n<=Math.min(doc.numPages,15);n++){const page=await doc.getPage(n),content=await page.getTextContent();pages.push(content.items.map(i=>i.str||'').join(' '));}return {finalUrl:current,title:'PDF document',text:pages.join('\n').slice(0,60000)};}
   finally{await doc.destroy();}
  }
  return {...await extractReadableReference(bytes.toString('utf8'),type,current),finalUrl:current};
 }
 throw Error('Too many redirects');
}
