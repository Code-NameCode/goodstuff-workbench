import {_electron as electron} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-ui-preview-'));
const fixture=http.createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<title>Browser fixture</title><h1>Browser fixture</h1>');});
await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+fixture.address().port+'/';
const bin=path.join(dir,'bin');fs.mkdirSync(bin);
function fakeAgent(){
 const {execFile}=require('node:child_process');
 if(process.argv.includes('--version')){console.log('opencode v1.0.0');return;}
 let prompt='';process.stdin.on('data',chunk=>prompt+=chunk);
 process.stdin.on('end',()=>setTimeout(()=>{
  const match=prompt.match(/The in-app browser is available through the command ("(?:\\.|[^"])*")/);
  if(!match)throw Error('Browser command missing');
  const command=JSON.parse(match[1]),windows=process.platform==='win32',inspect=prompt.includes('Inspect browser fixture');
  const operation=inspect?'inspect':'navigate "'+process.env.FIXTURE_URL+'"';
  const args=windows?['/d','/s','/c','""'+command+'" '+operation+'"']:inspect?['inspect']:['navigate',process.env.FIXTURE_URL];
  execFile(windows?'cmd.exe':command,args,{windowsVerbatimArguments:windows,windowsHide:true},(error,stdout)=>{
   if(error)throw error;
   if(!stdout.includes(process.env.FIXTURE_URL))throw Error('Unexpected browser response');
   console.log(JSON.stringify({type:'text',part:{id:'result',text:inspect?'Browser inspected fixture.':'Browser visited the fixture.'}}));
  });
 },500));
}
fs.writeFileSync(path.join(bin,'fixture.cjs'),'('+fakeAgent.toString()+')();');
if(process.platform==='win32')fs.writeFileSync(path.join(bin,'opencode.cmd'),'@"'+process.execPath+'" "%~dp0fixture.cjs" %*\r\n');
else fs.writeFileSync(path.join(bin,'opencode'),'#!/usr/bin/env node\n('+fakeAgent.toString()+')();',{mode:0o755});
const date=new Date().toISOString();
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify({
 projects:[],schedules:[],tabs:[],settings:{},connections:[],
 sessions:[{id:'fixture',projectId:null,title:'Preview fixture',agent:'opencode',status:'completed',created:date,updated:date,messages:[
  {role:'user',text:'Show a preview',at:date},
  {role:'assistant',at:date,text:'[Open fixture]('+url+')\n\n\`\`\`html\n<h1>Rendered example</h1>\n\`\`\`'}
 ]}]
}));
let app;
try{
 const executablePath=path.join(root,'node_modules','electron','dist',process.platform==='win32'?'electron.exe':'electron');
 app=await electron.launch({executablePath,args:[root,'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,PATH:bin+path.delimiter+process.env.PATH,FIXTURE_URL:url,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 await page.getByText('No projects yet').waitFor();
 await page.getByRole('button',{name:'Create project'}).click();
 await page.getByRole('dialog').waitFor();
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('button',{name:'Preview fixture',exact:true}).click();
 await page.locator('.chat-code-block').getByRole('button',{name:'Preview'}).click();
 assert.match(await page.frameLocator('iframe[title="Code preview"]').locator('h1').innerText(),/Rendered example/);
 await page.getByRole('link',{name:'Open fixture'}).click();
 await page.getByRole('textbox',{name:'Browser address'}).waitFor();
 await app.evaluate(async(_electron,url)=>{
  for(let i=0;i<50;i++){
   const tabs=globalThis.workbenchBrowser.list();
   if(tabs.some(tab=>tab.url===url))return;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Native browser did not open the fixture');
 },url);
 const session=await page.evaluate(async()=>{
  const response=await fetch('/api/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agent:'opencode',prompt:'Open the browser fixture'})});
  return response.json();
 });
 await page.getByRole('button',{name:'Open the browser fixture',exact:true}).click();
 await page.getByText('Browser visited the fixture.',{exact:true}).waitFor({timeout:15000});
 await page.getByRole('button',{name:'Agent browser',exact:true}).waitFor();
 assert.equal(await page.locator('.dock-tab-label[title="Agent browser"]').getAttribute('aria-pressed'),'true');
 assert(session.id);
 const inspected=await page.evaluate(async id=>{
  await fetch('/api/session/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action:'send',prompt:'Inspect browser fixture'})});
  for(let i=0;i<100;i++){
   const s=(await (await fetch('/api/state')).json()).sessions.find(x=>x.id===id);
   if(s.status!=='running')return s;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Inspection did not finish');
 },session.id);
 assert.match(inspected.messages.at(-1).text,/Browser inspected fixture/);
 const screenshot=await page.evaluate(async id=>{
  const response=await fetch('/api/session/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action:'send',prompt:'Get me a screenshot of the page'})});
  await response.json();
  for(let i=0;i<100;i++){
   const state=await (await fetch('/api/state')).json(),session=state.sessions.find(s=>s.id===id);
   if(session.status!=='running')return session;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Screenshot did not finish');
 },session.id);
 assert.match(screenshot.messages.at(-1).text,/Screenshot captured/);
 assert(screenshot.messages.at(-1).files?.length);
 console.log('Chat preview, project creation and native browser verified.');
}finally{
 await app?.close();await new Promise(resolve=>fixture.close(resolve));
 fs.rmSync(dir,{recursive:true,force:true});
}
