import {_electron as electron} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
if(process.platform!=='linux'){console.log('The headless Electron fixture currently targets Linux. Use npm test for portable API checks.');process.exit(0);}
const base=fileURLToPath(new URL('..',import.meta.url));process.chdir(base);fs.mkdirSync('screenshots/v7',{recursive:true});
const data=fs.mkdtempSync(path.join(os.tmpdir(),'wb-unified-ui-')),bin=path.join(data,'bin'),project=path.join(data,'projects','Workbench Studio');
fs.mkdirSync(bin);fs.mkdirSync(path.join(project,'.agents','skills','invoice-review'),{recursive:true});
fs.writeFileSync(path.join(project,'.agents','skills','invoice-review','SKILL.md'),'---\nname: invoice-review\ndescription: Review invoices and draft email replies\n---\nReview invoice details and create a draft.');
function tinyPdf(){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const stream='BT /F1 16 Tf 30 120 Td (Workbench sample invoice) Tj ET';
 objects.push('<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream');
 let out='%PDF-1.4\n',offset=[0];objects.forEach((v,i)=>{offset.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+v+'\nendobj\n';});
 const xref=Buffer.byteLength(out);out+='xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return out;
}
fs.writeFileSync(path.join(project,'invoice.pdf'),tinyPdf());
fs.writeFileSync(path.join(project,'notes.txt'),'Invoice review notes\nCheck due date and amount.\n');
fs.writeFileSync(path.join(project,'report.md'),'# Project report\n\nReview incoming invoices.\n');
fs.writeFileSync(path.join(project,'analysis.ipynb'),JSON.stringify({cells:[{cell_type:'markdown',source:['# Invoice analysis\n']},{cell_type:'code',source:['total = 1250\n'],metadata:{},outputs:[],execution_count:null}],metadata:{},nbformat:4,nbformat_minor:5},null,2));
fs.writeFileSync(path.join(bin,'codex'),`#!/usr/bin/env node
let s='';process.stdin.on('data',b=>s+=b);process.stdin.on('end',()=>{require('fs').appendFileSync(process.env.WORKBENCH_DATA+'/received.jsonl',JSON.stringify({text:s,args:process.argv.slice(2)})+'\\n');
console.log(JSON.stringify({type:'thread.started',thread_id:'test-thread'}));
console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:JSON.stringify({title:'Invoice review complete',summary:'Invoice checked. Draft reply ready for review.',draftEmail:{to:'accounts@example.test',subject:'Invoice received',body:'Thank you for sending your invoice. We will review the details.'}})}}));});`,{mode:0o755});
const fixture=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><title>Invoice reference fixture</title><body><h1>Invoice details</h1><p id="reference">Invoice 123 total R1,250.00</p></body></html>')});await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
const app=await electron.launch({executablePath:base+'/node_modules/electron/dist/electron',args:[base,'--no-sandbox','--ozone-platform=headless','--disable-gpu','--user-data-dir='+data+'/electron'],env:{...process.env,WORKBENCH_DATA:data,PATH:bin+':'+process.env.PATH}});
let p;
try{
 p=await app.firstWindow();p.on('pageerror',e=>console.error('PAGE ERROR',e));await p.setViewportSize({width:1500,height:950});await p.locator('.new-session').click();await p.getByRole('button',{name:'Open workspace panel'}).click();await p.locator('.monaco-editor').first().waitFor({timeout:15000});await p.waitForTimeout(500);
 const api=async(route,method='GET',body)=>p.evaluate(async({route,method,body})=>{const r=await fetch('/api/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return await r.json()},{route,method,body});
 const state=await api('state'),pid=state.projects[0].id;
 spawnSync('git',['init'],{cwd:project});spawnSync('git',['add','.'],{cwd:project});spawnSync('git',['-c','user.email=test@example.test','-c','user.name=Fixture','commit','-m','Initial'],{cwd:project});fs.appendFileSync(path.join(project,'report.md'),'\nPrepared for review.\n');
 await p.screenshot({path:'screenshots/v7/Workbench-Unified-Workspace.png'});
 await p.keyboard.press('Control+k');await p.getByRole('textbox',{name:'Search commands'}).fill('notes.txt');await p.getByRole('option',{name:/Attach notes.txt/}).waitFor();await p.screenshot({path:'screenshots/v7/Workbench-Command-Palette.png'});await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await p.locator('.reference-strip .reference-chip').filter({hasText:'notes.txt'}).waitFor();
 const msg=p.getByRole('textbox',{name:'Message'});await msg.fill('@notes');await p.getByRole('option',{name:/notes.txt.*Captured reference/}).waitFor();await msg.press('Enter');assert.equal(await msg.inputValue(),'');
 await p.locator('.tree-row').filter({hasText:'report.md'}).dragTo(p.locator('.composer'));await p.locator('.reference-strip .reference-chip').filter({hasText:'report.md'}).waitFor();
 await p.locator('.tree-row').filter({hasText:'notes.txt'}).click({button:'right'});await p.getByRole('menuitem',{name:'Send to Agent'}).click();
 await p.locator('.tree-row').filter({hasText:'notes.txt'}).click();await p.locator('.editor-section .panel-heading b').filter({hasText:'notes.txt'}).waitFor();
 await p.locator('.monaco-editor .view-lines').first().click({position:{x:90,y:15}});await p.keyboard.press('Control+a');await p.keyboard.insertText('Invoice review notes\nUpdated manually by user.');
 await p.getByRole('button',{name:'Save',exact:true}).waitFor();await msg.fill('Review the reference and my manual edit.');await p.getByRole('button',{name:'Mode',exact:true}).click();await p.getByRole('option',{name:/^Plan/}).click();await msg.press('Control+Enter');
 await p.locator('.chat-title .badge').filter({hasText:'completed'}).waitFor({timeout:15000});
 const calls=fs.readFileSync(data+'/received.jsonl','utf8').trim().split('\n').map(JSON.parse);assert.match(calls[0].text,/Updated manually by user/);assert.match(calls[0].text,/Check due date and amount/);
 await p.getByRole('button',{name:'Save',exact:true}).click();await p.getByRole('button',{name:'Save',exact:true}).waitFor({state:'hidden'});fs.writeFileSync(path.join(project,'notes.txt'),'External file update');await p.locator('.monaco-editor .view-lines').filter({hasText:'External file update'}).waitFor({timeout:8000});
 await p.getByRole('button',{name:'Workspace tools',exact:true}).click(); await p.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:/Inbox/}).click();await p.locator('.review-card').filter({hasText:'Invoice review complete'}).first().waitFor();await p.screenshot({path:'screenshots/v7/Workbench-Inbox.png'});await p.locator('.review-card').filter({hasText:'Invoice review complete'}).first().getByRole('button',{name:'Approve'}).click();await p.getByRole('button',{name:'Approved',exact:true}).click();await p.locator('.review-card').filter({hasText:'Invoice review complete'}).first().waitFor();
 await p.getByRole('button',{name:'Workspace tools',exact:true}).click(); await p.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:/Automations/}).click();await p.getByRole('button',{name:'New trigger'}).click();await p.getByRole('button',{name:'Webhook',exact:true}).click();await p.getByLabel('Name',{exact:true}).fill('Invoice intake');await p.getByLabel('Bound skill').selectOption('invoice-review');await p.getByRole('button',{name:'Create trigger',exact:true}).click();await p.getByRole('dialog',{name:'Webhook credentials'}).waitFor();await p.getByRole('button',{name:'Done',exact:true}).click();
 await p.locator('.trigger-card').filter({hasText:'Invoice intake'}).getByRole('button',{name:'Run now'}).click();await p.locator('.trigger-section .project-card .badge').filter({hasText:'completed'}).waitFor();await p.screenshot({path:'screenshots/v7/Workbench-Automations.png'});
 // Pair panes remain intact with the composer.
 await p.locator('.new-session').click();await p.getByRole('button',{name:'Add panel',exact:true}).click();await p.locator('.dropdown button').filter({hasText:'Artifacts'}).click();await p.locator('.artifact-row').filter({hasText:'analysis.ipynb'}).click();await p.getByLabel('Notebook cell 2').waitFor();await p.getByLabel('Notebook cell 2').fill('total = 1400\n');await p.getByRole('button',{name:'Pin pane for pair mode'}).click();
 await p.getByRole('button',{name:'Add panel',exact:true}).click();await p.locator('.dropdown button').filter({hasText:'Changes'}).click();await p.locator('.pair-active').waitFor();await p.locator('.tree-row').filter({hasText:'report.md'}).last().click();await p.locator('.diff-hunks .ref-button').first().waitFor();await p.screenshot({path:'screenshots/v7/Workbench-Pair-Mode.png'});
 await p.getByRole('button',{name:'Pin pane for pair mode'}).click();
 await p.getByRole('button',{name:'Add panel',exact:true}).click();await p.locator('.dropdown button').filter({hasText:'PDF'}).click();await p.locator('.active-pane .artifact-row').filter({hasText:'invoice.pdf'}).click();
 await p.locator('.pdf-text').filter({hasText:'Workbench sample invoice'}).waitFor();await p.locator('.pdf-canvas img').evaluate(async img=>{await img.decode()});
 await p.locator('.pdf-text').evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const s=window.getSelection();s.removeAllRanges();s.addRange(r)});
 await p.locator('.pdf-text').click({button:'right'});await p.getByRole('menuitem',{name:'Send to Agent'}).click();await p.locator('.reference-chip').filter({hasText:'invoice.pdf'}).waitFor();
 await p.screenshot({path:'screenshots/v7/Workbench-PDF-Reference.png'});
 // Verify native browser captured text directly from a local fixture DOM.
 await p.getByRole('button',{name:'Add panel',exact:true}).click();await p.locator('.dropdown button').filter({hasText:'Browser'}).click();
 const local='http://127.0.0.1:'+fixture.address().port+'/';await p.getByRole('textbox',{name:'Browser address'}).fill(local);await p.getByRole('button',{name:'Navigate',exact:true}).click();
 await app.evaluate(async ({webContents},url)=>{for(let i=0;i<30;i++){const v=webContents.getAllWebContents().find(v=>v.getURL()===url);if(v){try{await v.executeJavaScript("(()=>{const el=document.getElementById('reference'); if(!el)throw Error('not loaded'); const r=document.createRange();r.selectNodeContents(el);const s=window.getSelection();s.removeAllRanges();s.addRange(r);return true;})()");return}catch{}}await new Promise(r=>setTimeout(r,100))}throw Error('Native view not ready')},local);
 await p.getByRole('button',{name:'Capture browser selection'}).click();await p.locator('.reference-chip').filter({hasText:'Invoice reference fixture'}).waitFor();assert((await api('state')).references.some(r=>r.kind==='browser'&&r.text==='Invoice 123 total R1,250.00'));
 await p.keyboard.press('Control+k');await p.getByRole('textbox',{name:'Search commands'}).waitFor();await p.keyboard.press('Escape');
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400);await msg.fill('Review attached context.');await p.waitForTimeout(220);await p.screenshot({path:'screenshots/v7/Workbench-Unified-Mobile.png'});
 const bounds=await p.locator('.composer').evaluate(el=>({w:el.clientWidth,s:el.scrollWidth}));assert(bounds.s<=bounds.w+1,JSON.stringify(bounds));
 console.log('UI passed: palette, @ references, right-click, editor delta, inbox review, trigger creation and run, notebook/pinned diff, native browser selection, mobile.');
}finally{if(p)try{await p.screenshot({path:path.join(data,'last.png')})}catch{};await app.close();fixture.close();fs.rmSync(data,{recursive:true,force:true});}
