import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-chat-navigation-'));
const at=new Date().toISOString(),long=Array.from({length:90},(_,i)=>'Line '+i+' of a long message.').join('\n');
const messages=[
 {role:'user',text:'First question',at},{role:'assistant',text:long,at,events:[{id:'think',type:'thinking',label:'Thinking',status:'completed',startedAt:1000,endedAt:7000}]},
 {role:'user',text:long,at},{role:'assistant',text:long,at},
 {role:'user',text:'Last question',at},{role:'assistant',text:long,at}];
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify({projects:[],sessions:[{id:'fixture',projectId:null,title:'Navigation fixture',agent:'pi',status:'completed',created:at,updated:at,messages}],schedules:[],tabs:[],settings:{}}));
let app;
try{
 const packaged=process.env.WB_TEST_PACKAGED==='1';
 app=await electron.launch({executablePath:path.resolve(packaged?'release/win-unpacked/Goodstuff-Work.exe':'node_modules/electron/dist/electron.exe'),args:[...(packaged?[]:[process.cwd()]),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();await page.locator('#startup-splash').waitFor({state:'hidden',timeout:20000});
 await page.setViewportSize({width:1600,height:900});
 await page.getByRole('button',{name:'Navigation fixture',exact:true}).first().click();
 await page.getByRole('navigation',{name:'Chat navigation'}).waitFor();
 assert.equal(await page.locator('.message.assistant .message-toggle').count(),0);
 await page.locator('.message.user .message-toggle').waitFor();
 assert.equal(await page.locator('time.message-time').count(),6);
 await page.locator('.activity-summary').getByText('Thought for 6s',{exact:false}).waitFor();
 const bounds=await page.locator('.chat-history>.messages').evaluate(el=>({right:el.getBoundingClientRect().right,main:el.closest('.main').getBoundingClientRect().right}));
 assert.ok(Math.abs(bounds.right-bounds.main)<2,JSON.stringify(bounds));
 await page.getByRole('button',{name:/Jump to message 1:/}).click();
 await page.getByRole('button',{name:'Latest',exact:true}).waitFor();
 await page.getByRole('button',{name:'Latest',exact:true}).click();
 await page.waitForFunction(()=>{const e=document.querySelector('.chat-history>.messages');return e.scrollHeight-e.clientHeight-e.scrollTop<5;});
 console.log('Desktop chat navigation, timestamps, thought duration, clipping and scrollbar alignment passed.');
}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
