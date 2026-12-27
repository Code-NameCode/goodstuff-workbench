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
function entities(s){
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
  return {title,text:text.slice(0,60000)};
 }
 return {title:'',text:body.trim().slice(0,60000)};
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
export async function readPublicLink(url){
 const signal=AbortSignal.timeout(15000);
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
  return {...extractReference(bytes.toString('utf8'),type),finalUrl:current};
 }
 throw Error('Too many redirects');
}
