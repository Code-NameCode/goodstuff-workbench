import {_electron as electron} from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-pi-ui-'));
let requests=0;
const fixture=http.createServer(async(req,res)=>{
 let body='';for await(const chunk of req)body+=chunk;
 const data=JSON.parse(body);requests++;
 res.writeHead(200,{'Content-Type':'text/event-stream'});
 const send=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',created:1,model:'fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n');
 if(requests===1){send({role:'assistant',tool_calls:[{index:0,id:'call1',type:'function',function:{name:'ls',arguments:'{"path":"."}'}}]});send({},'tool_calls');}
 else{send({role:'assistant',content:'A long reply.\n\n'.repeat(55)});send({},'stop');}
 res.end('data: [DONE]\n\n');
});
await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
let app;
try{
 const packaged=process.env.WB_TEST_PACKAGED==='1';
 const executablePath=path.resolve(packaged?'release/win-unpacked/Goodstuff-Work.exe':'node_modules/electron/dist/electron.exe');
 app=await electron.launch({executablePath,args:[...(packaged?[]:[process.cwd()]),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'Providers',exact:true}).click();
 await page.getByRole('button',{name:'Add provider'}).click();
 await page.getByLabel('Provider ID').fill('fixture');
 await page.getByLabel('Display name').fill('Fixture');
 await page.getByLabel('Base URL').fill('http://127.0.0.1:'+fixture.address().port+'/v1');
 await page.getByLabel('API key',{exact:true}).fill('fixture-secret');
 await page.getByLabel(/Model IDs/).fill('fixture');
 await page.getByRole('button',{name:'Save provider'}).click();
 await page.getByText('Fixture',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Disable',exact:true}).click();
 await page.getByRole('button',{name:'Enable',exact:true}).click();
 await page.getByRole('button',{name:'Back to chat'}).click();
 await page.getByRole('button',{name:'Model and agent'}).click();
 await page.getByRole('button',{name:'Fixture · fixture',exact:true}).click();
 const input=page.getByRole('textbox',{name:'Message'});
 await input.fill('Inspect files');await input.press('Enter');
 try{await page.getByRole('button',{name:'View more'}).waitFor({timeout:20000});}
 catch(error){console.error('Requests:',requests,await page.locator('body').innerText());throw error;}
 const group=page.locator('.activity-summary').first();
 assert.equal(await group.getAttribute('aria-expanded'),'false');
 await group.click();assert.equal(await group.getAttribute('aria-expanded'),'true');
 await page.locator('.agent-event summary').first().click();
 await page.getByRole('button',{name:'View more'}).click();
 await page.getByRole('button',{name:'View less'}).click();
 assert.equal(requests,2);
 await input.fill('Long user paste\n'.repeat(60));await input.press('Enter');
 const user=page.locator('article.message.user').last();
 await user.getByRole('button',{name:'View more'}).waitFor();
 await user.getByRole('button',{name:'View more'}).click();
 await user.getByRole('button',{name:'View less'}).click();
 console.log('Desktop Pi provider settings, streaming activity and clamping passed.');
}finally{await app?.close();fixture.closeAllConnections();await new Promise(resolve=>fixture.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
