import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createArtifactPreviews} from '../server/artifact-preview.mjs';

test('phone browser links expose only permitted project files and expire on close',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-phone-file-'));
 try{
  fs.writeFileSync(path.join(root,'index.html'),'<link rel="stylesheet" href="style.css">');
  fs.writeFileSync(path.join(root,'style.css'),'body{color:red}');
  fs.writeFileSync(path.join(root,'notes.md'),'# Notes');
  fs.writeFileSync(path.join(root,'.env'),'SECRET=private');
  const previews=createArtifactPreviews({findProject:()=>({path:root}),safeFile:(_id,file)=>{
   const resolved=path.resolve(root,file);if(!resolved.startsWith(root+path.sep))throw Error('Outside project');return resolved;
  }});
  let response;
  const serve=(url,forwarded)=>previews.serve({method:'GET',headers:{host:'localhost:4317','x-forwarded-host':forwarded}},
   {writeHead:(status,headers)=>{response={status,headers};},end:bytes=>{response.bytes=bytes;}},
   new URL(url,'http://localhost:4317'));
  assert.throws(()=>previews.grantFile({projectId:'p',file:'.env'}));
  assert.throws(()=>previews.grantFile({projectId:'p',file:'../outside.html'}));
  const html=previews.grantFile({projectId:'p',file:'index.html'});
  serve(html.url,'phone.example.ts.net:8443');
  assert.equal(response.status,200);assert.match(response.headers['Content-Type'],/text\/html/);
  assert.match(response.headers['Content-Security-Policy'],/https:\/\/phone\.example\.ts\.net:8443\/api\/artifact-assets\//);
  serve('/api/artifact-assets/'+html.token+'/style.css');assert.equal(response.status,200);
  const text=previews.grantFile({projectId:'p',file:'notes.md'});
  serve(text.url);assert.equal(response.bytes.toString(),'# Notes');
  serve('/api/artifact-assets/'+text.token+'/style.css');assert.equal(response.status,404);
  previews.close(html.token);serve(html.url);assert.equal(response.status,404);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
