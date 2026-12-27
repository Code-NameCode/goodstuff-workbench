import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright-core';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-custom-tabs-ui-'));
process.env.WORKBENCH_DATA=dir;
const {startServer}=await import('../server/index.mjs');
const server=startServer(0);await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port;
async function request(route,method='GET',body){
 const r=await fetch(base+'/api/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const result=await r.json();assert.ok(r.ok,JSON.stringify(result));return result;
}
let browser;
try{
 const project=await request('projects','POST',{name:'Custom tabs test'});
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.getByRole('button',{name:'Open workspace panel'}).click();
 await page.getByRole('button',{name:'Add panel',exact:true}).click();
 const panelOptions=await page.locator('.dock-bar .dropdown button').allTextContents();
 assert.deepEqual(panelOptions.slice(-2),['Activity','Add New']);
 await page.getByRole('button',{name:'Add New',exact:true}).click();
 await page.getByLabel('Tab name').fill('Launch tasks');
 await page.getByRole('button',{name:'To-Do List',exact:true}).click();
 await page.getByRole('button',{name:'Create tab',exact:true}).click();
 await page.getByRole('heading',{name:'Launch tasks'}).waitFor();
 await page.getByLabel('New task').fill('Write release notes');
 await page.getByRole('button',{name:'Add',exact:true}).click();
 await page.getByLabel('Complete Write release notes').check();
 const [tab]=await request('custom-tabs?project='+project.id);
 assert.equal(tab.state.items[0].status,'done');
 await request('custom-tabs','PATCH',{projectId:project.id,id:tab.id,revision:tab.revision,payload:{operations:[{collection:'items',action:'upsert',item:{id:tab.state.items[0].id,text:'Updated by agent'}}]}});
 await page.getByLabel('Complete Updated by agent').waitFor();
 await page.reload();
 await page.getByRole('button',{name:'Launch tasks',exact:true}).click();
 await page.getByLabel('Complete Updated by agent').waitFor();
 await page.getByRole('button',{name:'Add panel',exact:true}).click();
 await page.getByRole('button',{name:'Add New',exact:true}).click();
 await page.getByLabel('Tab name').fill('Ideas');
 await page.getByRole('button',{name:'Whiteboard',exact:true}).click();
 await page.getByRole('button',{name:'Create tab',exact:true}).click();
 await page.getByRole('button',{name:'Note',exact:true}).click();
 await page.locator('.custom-node textarea').fill('A useful idea');
 await page.getByRole('button',{name:'Shape',exact:true}).click();
 await page.getByRole('button',{name:'Connect',exact:true}).click();
 await page.locator('.custom-node').first().click();
 await page.locator('.custom-node').last().click();
 const boards=await request('custom-tabs?project='+project.id);
 assert.equal(boards.find(t=>t.name==='Ideas').state.edges.length,1);
 assert.deepEqual(errors,[]);
 console.log('Custom tab creation, editing, live sync, reload and whiteboard connections verified.');
}finally{await browser?.close();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
