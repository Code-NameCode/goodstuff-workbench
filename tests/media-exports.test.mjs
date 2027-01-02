import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {validateSvg} from '../server/svg.mjs';
import {createChatFiles} from '../server/chat-files.mjs';
import {createLibrary} from '../server/library.mjs';
import {styledHtml,styledExport,styledMarkdown} from '../server/styled-export.mjs';
import {createArtifactPreviews} from '../server/artifact-preview.mjs';
import {createSubagents} from '../server/subagents.mjs';

const svg='<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#123456"/></svg>';
test('SVG uploads are validated and active content is rejected',()=>{
 assert.match(validateSvg(svg).toString(),/<rect/);
 assert.match(validateSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 10" stroke-miterlimit="4" vector-effect="non-scaling-stroke" paint-order="stroke fill" pathLength="10"/><text xml:space="preserve">Hello</text></svg>').toString(),/stroke-miterlimit/);
 assert.throws(()=>validateSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect onload="alert(1)"/></svg>'),/Unsafe SVG attribute: onload/);
 for(const bad of ['<script>alert(1)</script>','<foreignObject/>','<rect onload="alert(1)"/>','<use href="https://example.com/a.svg"/>','<style>@import "https://example.com";</style>']){
  assert.throws(()=>validateSvg('<svg xmlns="http://www.w3.org/2000/svg">'+bad+'</svg>'));
 }
 assert.throws(()=>validateSvg('<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg"/>'));
});
test('SVG survives chat and library storage',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-media-test-'));
 try{
  const file={name:'diagram.svg',data:Buffer.from(svg).toString('base64')};
  const chat=createChatFiles(dir),session={id:'session',messages:[]};
  const [saved]=chat.saveUploads(session,[file],new Date().toISOString());
  session.messages.push({files:[saved]});assert.equal(chat.open(session,saved.id).mime,'image/svg+xml');
  const library=createLibrary({data:dir});
  const item=library.save({kind:'extras',title:'Diagram',file});
  assert.equal(library.file(item.id).metadata.mime,'image/svg+xml');
  assert.throws(()=>chat.saveUploads(session,[{name:'bad.svg',data:Buffer.from('<svg><script/></svg>').toString('base64')}],new Date().toISOString()));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('styled exports retain Markdown and prevent active HTML and unsafe links',()=>{
 const item={title:'<Report>',content:'# Findings\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1))\n\n![banner](quick-banner.svg)'};
 const html=styledHtml(item);
 assert.match(html,/&lt;Report&gt;/);assert.doesNotMatch(html,/<script>|href="javascript:/);
 assert.match(html,/data:image\/svg\+xml;base64/);
 assert.match(styledMarkdown(item),/theme: goodstuff/);
 assert.equal(styledExport(item,'md-css').bytes.subarray(0,2).toString(),'PK');
 assert.throws(()=>styledExport(item,'unknown'));
});
test('artifact grants scope paths, origins and lifetime',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-preview-test-'));
 try{
  fs.writeFileSync(path.join(dir,'index.html'),'<link href="/style.css">');
  fs.writeFileSync(path.join(dir,'style.css'),'body{color:red}');
  const service=createArtifactPreviews({findProject:()=>({path:dir}),safeFile:(_id,rel)=>{
   const file=path.resolve(dir,rel);if(!file.startsWith(dir+path.sep))throw Error();return file;
  }});
  assert.throws(()=>service.grant({projectId:'p',file:'index.html',content:'',origins:['http://example.com']}));
  const grant=service.grant({projectId:'p',file:'index.html',content:'<link href="/style.css">'});
  let result={};const res={writeHead:(status,headers)=>{result={status,headers};},end:bytes=>{result.bytes=bytes;}};
  const serve=s=>service.serve({method:'GET',headers:{host:'localhost:4317'}},res,new URL(s,'http://localhost:4317'));
  serve(grant.url);assert.equal(result.status,200);assert.match(result.bytes.toString(),new RegExp(grant.token));
  assert.match(result.headers['Content-Security-Policy'],/sandbox allow-scripts/);
  serve('/api/artifact-assets/'+grant.token+'/.env');assert.equal(result.status,404);
  service.close(grant.token);serve(grant.url);assert.equal(result.status,404);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('delegation is scoped, observable and revoked',async()=>{
 const events=[];
 const service=createSubagents({findProject:()=>({path:'.'}),safeFile:()=>{throw Error('Denied');},providers:{},
  runPi:({context,childOnly,onEvent})=>{
   assert.equal(childOnly,true);
   return {kill(){},done:context.then(()=>onEvent({type:'message_update',assistantMessageEvent:{type:'text_delta',delta:'Review complete'}}))};
  }});
 const grant=service.grant({agent:{kind:'pi'},onEvent:e=>events.push(e)});
 assert.equal(await service.call(grant.token,{task:'Review'}),'Review complete');
 assert.deepEqual(events.map(e=>e.status),['running','completed']);
 await assert.rejects(service.call(grant.token,{task:'Review',paths:['.env']}));
 const rpc=await service.rpc(grant.token,{id:1,method:'tools/list'});assert.equal(rpc.result.tools[0].name,'delegate_research');
 grant.close();await assert.rejects(service.call(grant.token,{task:'Review'}));
});
