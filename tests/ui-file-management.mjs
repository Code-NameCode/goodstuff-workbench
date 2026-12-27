import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright-core';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-files-ui-'));
process.env.WORKBENCH_DATA=dir;
const {startServer}=await import('../server/index.mjs');
const server=startServer(0);await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port;
async function request(route,method='GET',body){
 const response=await fetch(base+'/api/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const result=await response.json();assert.ok(response.ok,JSON.stringify(result));return result;
}
let browser;
try{
 const project=await request('projects','POST',{name:'File management test'});
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.getByRole('button',{name:'Open workspace panel'}).click();
 await page.getByRole('button',{name:'New folder',exact:true}).click();
 await page.getByLabel('Item name').fill('src');await page.getByRole('button',{name:'Save',exact:true}).click();
 await page.getByRole('dialog',{name:'Manage file'}).waitFor({state:'hidden'});
 await page.getByRole('button',{name:'New file',exact:true}).click();
 await page.getByLabel('Item name').fill('main.js');await page.getByRole('button',{name:'Save',exact:true}).click();
 await page.getByRole('dialog',{name:'Manage file'}).waitFor({state:'hidden'});
 const row=page.locator('.tree-row').filter({hasText:'main.js'});
 await row.waitFor();assert.ok(await row.locator('img').getAttribute('src'));
 const doc=await request('files?project='+project.id+'&path=src%2Fmain.js');
 await request('files','PUT',{project:project.id,path:'src/main.js',content:'const value = 1;',baseHash:doc.hash});
 await page.getByRole('button',{name:'Rename',exact:true}).click();
 await page.getByLabel('Item name').fill('app.js');await page.getByRole('button',{name:'Save',exact:true}).click();
 await page.getByRole('dialog',{name:'Manage file'}).waitFor({state:'hidden'});
 assert.equal((await request('files?project='+project.id+'&path=src%2Fapp.js')).content,'const value = 1;');
 await page.getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByRole('dialog',{name:'Manage file'}).getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByRole('dialog',{name:'Manage file'}).waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 console.log('Files panel creation, icon, editing, rename and deletion verified.');
}finally{await browser?.close();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
