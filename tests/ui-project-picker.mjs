import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-project-picker-'));
const projects=['Alpha','Beta'].map(name=>{const folder=path.join(dir,name);fs.mkdirSync(folder);return {id:name.toLowerCase(),name,path:folder};});
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify({projects,sessions:[],schedules:[],tabs:[],settings:{}}));
let app;
try{
 app=await electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),args:[process.cwd(),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();await page.locator('#startup-splash').waitFor({state:'hidden',timeout:20000});
 await page.getByRole('button',{name:'New Session',exact:true}).click();
 assert.equal(await page.locator('.sidebar').getByRole('button',{name:'Search workspace'}).count(),0);
 await page.getByRole('button',{name:'Project',exact:true}).click();
 await page.getByRole('textbox',{name:'Find a project'}).fill('Beta');
 await page.locator('.project-picker-list').getByRole('button',{name:/Beta/}).click();
 assert.match(await page.getByRole('button',{name:'Project',exact:true}).innerText(),/Beta/);
 await page.getByRole('button',{name:'Project',exact:true}).click();
 await page.keyboard.press('Escape');assert.equal(await page.getByRole('textbox',{name:'Find a project'}).count(),0);
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click(); await page.locator('.sidebar').getByRole('button',{name:'Self edit',exact:true}).click();
 await page.getByRole('button',{name:'Enable & edit'}).waitFor();
 await page.getByText('Workbench source folder',{exact:true}).waitFor();
 console.log('Project picker and Self edit navigation passed.');
}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
