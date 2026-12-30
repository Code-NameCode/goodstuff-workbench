import {_electron as electron} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
if(process.platform!=='linux'){console.log('Headless Electron fixture targets Linux.');process.exit(0);}
const root=fileURLToPath(new URL('..',import.meta.url));process.chdir(root);fs.mkdirSync('screenshots/v7',{recursive:true});
const data=fs.mkdtempSync(path.join(os.tmpdir(),'wb-self-ui-')),bin=path.join(data,'bin');fs.mkdirSync(bin);
fs.writeFileSync(path.join(bin,'codex'),`#!/usr/bin/env node
const fs=require('node:fs');let prompt='';process.stdin.on('data',b=>prompt+=b);process.stdin.on('end',()=>{
 const f='src/main.jsx',css='src/workspace.css';
 if(!prompt.includes('Workbench self-edit project'))throw Error('Expected self-edit context');
 if(prompt.includes('break compilation'))fs.appendFileSync(f,'\\nconst invalid = ;\\n');
 else {fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('<h1>New session</h1>','<h1>Build something</h1>'));fs.appendFileSync(css,'\\n@media (min-width:701px){.sidebar{width:282px}}\\n');}
 console.log(JSON.stringify({type:'thread.started',thread_id:'self-fixture'}));
 console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Updated the new-session heading and widened the workspace sidebar.'}}));
});`,{mode:0o755});
const app=await electron.launch({executablePath:root+'/node_modules/electron/dist/electron',args:[root,'--no-sandbox','--ozone-platform=headless','--disable-gpu','--user-data-dir='+data+'/electron'],env:{...process.env,WORKBENCH_DATA:data,PATH:bin+':'+process.env.PATH}});
let p;
try{
 p=await app.firstWindow();p.on('pageerror',e=>console.error('PAGE ERROR',e));await p.setViewportSize({width:1536,height:960});
 const api=async(route,method='GET',body)=>p.evaluate(async({route,method,body})=>{const r=await fetch('/api/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()}},{route,method,body});
 const status=async()=>(await api('self/status')).data;
 const wait=async(fn)=>{for(let i=0;i<240;i++){const v=await fn();if(v)return v;await new Promise(r=>setTimeout(r,250))}throw Error('Timed out: '+JSON.stringify(await status()));};
 const assertSource=async()=>assert.equal(await p.locator('.sidebar').evaluate(el=>Math.round(el.getBoundingClientRect().width)),240);
 await p.getByRole('button',{name:'Workspace tools',exact:true}).click(); await p.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:/Self edit/}).click();
 await p.getByRole('button',{name:'Enable & edit'}).click();
 await p.locator('.self-session-notice').waitFor();await p.getByRole('heading',{name:'New session',exact:true}).waitFor();await assertSource();
 await p.locator('.project-picker .picker-trigger').filter({hasText:'main'}).waitFor();
 assert.equal(await p.locator('.main').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(9, 9, 11)');
 assert.equal(await p.locator('.composer').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
 assert.equal(await p.locator('.new-session').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(250, 250, 250)');
 await p.screenshot({path:'screenshots/v7/Workbench-Zinc-Desktop.png'});
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(250);
 assert(await p.locator('.composer').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await p.screenshot({path:'screenshots/v7/Workbench-Zinc-Mobile.png'});
 await p.setViewportSize({width:820,height:900});await p.waitForTimeout(150);await p.getByRole('button',{name:'Open workspace panel'}).click();await p.locator('.dock').waitFor({state:'visible'});assert.equal(await p.locator('.dock').evaluate(el=>Math.round(el.getBoundingClientRect().width)),820);await p.getByRole('button',{name:'Collapse panel'}).click();
 await p.setViewportSize({width:1536,height:960});await p.waitForTimeout(250);
 await p.keyboard.press('Control+k');await p.getByRole('textbox',{name:'Search commands'}).waitFor();await p.screenshot({path:'screenshots/v7/Workbench-Zinc-Command-Palette.png'});await p.keyboard.press('Escape');
 await p.getByRole('button',{name:'Model and agent'}).click();await p.getByRole('dialog',{name:'Choose agent and model'}).waitFor();await p.getByRole('option',{name:'Default model',exact:true}).click();
 await p.getByRole('textbox',{name:'Message'}).fill('Make the sidebar wider and change the new-session heading to Build something.');
 await p.getByRole('textbox',{name:'Message'}).press('Control+Enter');
 const ready=await wait(async()=>{const s=await status();if(s.status==='failed')throw Error(s.error+'\n'+s.log);return s.status==='ready'&&s});
 assert(ready.candidate.files.some(x=>x.path==='src/main.jsx'));assert(ready.candidate.files.some(x=>x.path==='src/workspace.css'));assert.equal(ready.active,null);await assertSource();
 await p.getByRole('button',{name:'Workspace tools',exact:true}).click(); await p.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:/Inbox/}).click();
 await p.locator('.review-card').filter({hasText:'Interface update ready'}).getByRole('button',{name:'Review & apply'}).click();
 await p.getByRole('button',{name:'Apply & reload'}).waitFor();await p.screenshot({path:'screenshots/v7/Workbench-Zinc-Self-Edit-Review.png'});
 const diff=await api('self/diff?id='+ready.candidate.id+'&path=src%2Fmain.jsx');assert.match(diff.data.modified,/<h1>Build something<\/h1>/);assert.match(diff.data.original,/<h1>New session<\/h1>/);
 assert.equal((await api('self/apply','POST',{id:'invalid'})).status,400);
 const source=path.join(data,'self-edit','source','src','workspace.css'),saved=fs.readFileSync(source);fs.appendFileSync(source,'\n/* stale */\n');
 assert.equal((await api('self/apply','POST',{id:ready.candidate.id})).status,400);fs.writeFileSync(source,saved);
 await p.getByRole('button',{name:'Apply & reload'}).click();await Promise.all([p.waitForEvent('domcontentloaded'),p.getByRole('button',{name:'Activate interface',exact:true}).click()]);
 await p.locator('.new-session').click();await p.getByRole('heading',{name:'Build something',exact:true}).waitFor();
 assert.equal(await p.locator('.sidebar').evaluate(el=>Math.round(el.getBoundingClientRect().width)),282);assert.equal((await status()).active,ready.candidate.id);
 await p.screenshot({path:'screenshots/v7/Workbench-Self-Edit-After.png'});
 // Verify compilation failures never replace the active interface.
 await p.getByRole('textbox',{name:'Message'}).fill('break compilation');await p.getByRole('textbox',{name:'Message'}).press('Control+Enter');
 await wait(async()=>{const s=await status();return s.status==='failed'&&s});assert.equal((await status()).active,ready.candidate.id);
 await p.getByRole('button',{name:'Workspace tools',exact:true}).click(); await p.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:/Self edit/}).click();await p.getByText('Build did not pass').waitFor();
 await p.screenshot({path:'screenshots/v7/Workbench-Self-Edit-Build-Failed.png'});
 await p.getByRole('button',{name:'Restore original'}).click();await Promise.all([p.waitForEvent('domcontentloaded'),p.getByRole('button',{name:'Restore interface',exact:true}).click()]);
 await p.locator('.new-session').click();await p.getByRole('heading',{name:'New session',exact:true}).waitFor();await assertSource();assert.equal((await status()).active,null);
 const state=(await api('state')).data;assert(state.sessions.length>=2);assert(state.inbox.some(i=>i.kind==='self-update'&&i.status==='approved'));
 assert.equal((await api('schedules','POST',{projectId:ready.projectId,prompt:'Modify Workbench'})).status,400);
 console.log('Self-edit UI passed: agent edits, production build, inbox review, exact candidate diff, stale and invalid approval rejection, activation/reload, compile failure isolation, rollback, data retention, background task rejection.');
}finally{if(p)try{await p.screenshot({path:'screenshots/v7/Workbench-Self-Edit-Last.png'})}catch{};await app.close();fs.rmSync(data,{recursive:true,force:true});}
