import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-council-ui-'));
const calls=[];
const requestHeaders=[];
let testedReasoningLimit=false;
const fixture=http.createServer(async(req,res)=>{
 let raw='';for await(const chunk of req)raw+=chunk;
 const body=JSON.parse(raw);calls.push(body);requestHeaders.push(req.headers);
 if(body.model==='alpha'&&!testedReasoningLimit){
  testedReasoningLimit=true;
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  res.end('data: '+JSON.stringify({id:'fixture',choices:[{index:0,delta:{reasoning_content:'test reasoning placeholder'},finish_reason:null}]})+'\n\ndata: '+JSON.stringify({id:'fixture',choices:[{index:0,delta:{},finish_reason:'length'}]})+'\n\ndata: [DONE]\n\n');return;
 }
 const text=raw.includes('Synthesize the discussion')?'## Conclusion\nUse a small focused change.\n```json\n["Which tests should we add?"]\n```':'Review the evidence and verify the small details.';
 res.writeHead(200,{'Content-Type':'text/event-stream'});
 res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',model:body.model,choices:[{index:0,delta:{role:'assistant',content:text},finish_reason:null}]})+'\n\n');
 setTimeout(()=>res.end('data: '+JSON.stringify({id:'fixture',choices:[{index:0,delta:{},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n'),100);
});
await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
let app;
try{
 app=await electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),args:[process.cwd(),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 page.on('pageerror',error=>console.error('Renderer error',error.message));
 await page.locator('#startup-splash').waitFor({state:'hidden'});
 const api=(route,method='GET',body)=>page.evaluate(async({route,method,body})=>{const r=await fetch('/api/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(await r.text());return r.json();},{route,method,body});
 await api('providers','POST',{id:'opencode-go',name:'Fixture',api:'openai-completions',baseUrl:'http://127.0.0.1:'+fixture.address().port+'/v1',models:[{id:'alpha',maxTokens:16384},{id:'beta',maxTokens:16384}]});
 await page.getByRole('button',{name:'Open Council',exact:true}).click();
 await page.getByRole('textbox',{name:'Council question'}).fill('How should we improve this design?');
 await page.getByLabel('Fixture · alpha',{exact:true}).check();
 await page.getByLabel('Fixture · beta',{exact:true}).check();
 await page.getByRole('button',{name:'Start Council',exact:true}).click({noWaitAfter:true,timeout:90000});
 await page.locator('.council-topic .badge').filter({hasText:'completed'}).waitFor({timeout:60000});
 assert.equal(calls.length,6);assert.equal(await page.locator('.council-entry').count(),5);
 assert.ok(calls.some(c=>(c.max_tokens||c.max_completion_tokens)===16384));
 assert.doesNotMatch(await page.locator('.council-transcript').innerText(),/test reasoning placeholder/);
 assert.ok(requestHeaders.every(h=>h['user-agent']==='Goodstuff-Work/0.5.0'&&h['x-opencode-session']));
 assert.equal(new Set(requestHeaders.map(h=>h['x-opencode-session'])).size,1);
 fs.mkdirSync('screenshots/council',{recursive:true});
 await page.screenshot({path:'screenshots/council/discussion.png'});
 assert.ok(calls.every(c=>JSON.parse(c.messages.findLast(m=>m.role==='user').content).projectContext===''));
 await page.getByRole('button',{name:'Send to main chat',exact:true}).click();
 assert.match(await page.getByRole('textbox',{name:'Message',exact:true}).inputValue(),/Which tests should we add/);
 await page.getByRole('button',{name:'Continue in Council',exact:true}).click();
 assert.equal(await page.getByRole('textbox',{name:'Council question'}).inputValue(),'Which tests should we add?');
 assert.equal(await page.getByLabel('Include project context').isDisabled(),true);
 const records=await api('council');assert.equal(records.length,1);
 await page.getByRole('combobox',{name:'Saved Council discussions'}).selectOption(records[0].id);
 await page.getByRole('button',{name:'Delete discussion',exact:true}).waitFor();
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Delete discussion',exact:true}).click();
 await page.getByRole('button',{name:'Start Council',exact:true}).waitFor();
 assert.equal((await api('council')).length,0);
 const project=await api('projects','POST',{name:'Council fixture'});
 fs.writeFileSync(path.join(project.path,'README.md'),'COUNCIL_PROJECT_MARKER');
 const before=await api('state');
 const withContext=await api('council','POST',{projectId:project.id,question:'Review the README',models:['opencode-go/alpha','opencode-go/beta'],rounds:1,useContext:true});
 let completed;
 for(let i=0;i<100;i++){completed=await api('council/discussion?id='+withContext.id);if(completed.status!=='running')break;await new Promise(r=>setTimeout(r,100));}
 assert.equal(completed.status,'completed');
 assert.ok(calls.some(c=>JSON.stringify(c).includes('COUNCIL_PROJECT_MARKER')));
 assert.equal(fs.readFileSync(path.join(project.path,'README.md'),'utf8'),'COUNCIL_PROJECT_MARKER');
 const after=await api('state');assert.deepEqual(after.sessions,before.sessions);
 assert.equal((await api('council')).length,0);assert.equal((await api('council?project='+project.id)).length,1);
 console.log('Council Electron UI passed with real provider adapter against local fixture. Live discussion, synthesis, history, deletion and both follow-up actions verified.');
}finally{
 await app?.close();fixture.closeAllConnections();await new Promise(r=>fixture.close(r));fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
