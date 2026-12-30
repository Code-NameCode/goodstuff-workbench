import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createSubagents} from '../server/subagents.mjs';

test('invalid delegation context is reported as failed activity',async()=>{
 const events=[],service=createSubagents({findProject:()=>({path:'.'}),safeFile:()=>{throw Error('Denied');}});
 const grant=service.grant({projectId:'project',agent:{kind:'pi'},onEvent:e=>events.push(e)});
 try{
  await assert.rejects(service.call(grant.token,{task:'Review',paths:['../private']}),/Private paths/);
  assert.deepEqual(events.map(e=>e.status),['failed']);
  assert.match(events[0].detail,/Private paths/);
 }finally{grant.close();}
});

test('CLI delegation adapters run bounded reviews with provider restrictions',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-cli-delegate-'));
 try{
  const script=path.join(dir,'fixture.cjs');
  fs.writeFileSync(script,`#!/usr/bin/env node
const args=process.argv.slice(2);
let kind=args[0]==='exec'?'codex':args[0]==='-p'?'claude':args[0]==='run'?'opencode':'gemini';
if(kind==='codex'&&!args.includes('read-only'))process.exit(2);
if(kind==='claude'&&!args.includes('--tools'))process.exit(2);
if(kind==='opencode'&&!process.env.OPENCODE_CONFIG_CONTENT.includes('deny'))process.exit(2);
if(kind==='gemini'&&!require('node:fs').existsSync(process.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH))process.exit(2);
const events={codex:{type:'item.completed',item:{id:'1',type:'agent_message',text:'Reviewed'}},
 claude:{type:'assistant',message:{id:'1',content:[{type:'text',text:'Reviewed'}]}},
 gemini:{type:'message',role:'assistant',content:'Reviewed'},
 opencode:{type:'text',part:{id:'1',text:'Reviewed'}}};
process.stdin.resume();process.stdin.on('end',()=>console.log(JSON.stringify(events[kind])));`,{mode:0o755});
  let executable=script;
  if(process.platform==='win32'){
   executable=path.join(dir,'fixture.cmd');
   fs.writeFileSync(executable,'@"'+process.execPath+'" "%~dp0fixture.cjs" %*\r\n');
  }
  const service=createSubagents({findProject:()=>({path:dir}),safeFile:()=>{throw Error('Denied');}});
  for(const kind of ['codex','claude','gemini','opencode']){
   const events=[],grant=service.grant({agent:{kind,executable},onEvent:e=>events.push(e)});
   try{assert.equal(await service.call(grant.token,{task:'Review'}),'Reviewed');
    assert.deepEqual(events.map(e=>e.status),['running','completed']);}
   finally{grant.close();}
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
