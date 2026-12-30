import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-pins-'));
let app;
try{
 app=await electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),
  args:[process.cwd(),'--user-data-dir='+path.join(dir,'electron')],
  env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 await page.locator('#startup-splash').waitFor({state:'hidden'});
 for(const name of ['First project','Second project']){
  await page.getByRole('button',{name:'Create project'}).click();
  await page.getByLabel('Project name').fill(name);
  await page.getByLabel('Project source').selectOption('new');
  await page.getByRole('button',{name:'Create project',exact:true}).last().click();
  await page.getByRole('button',{name:'Pin '+name,exact:true}).waitFor();
 }
 await page.getByRole('button',{name:'Pin First project',exact:true}).click();
 await page.getByRole('button',{name:'Unpin First project',exact:true}).waitFor();
 assert.equal(await page.locator('#sidebar-projects .project-row').first().innerText(),'First project');
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click(); const nav=page.getByRole('navigation',{name:'Workspace tools'});
 assert.ok((await nav.innerText()).indexOf('Automations')<(await nav.innerText()).indexOf('Inbox'));
 await nav.getByRole('button',{name:'Automations'}).click();
 const ideas=page.getByRole('region',{name:'Daily automation suggestions'});
 assert.equal(await ideas.locator('article').count(),4);
 await ideas.getByRole('button',{name:'Set up'}).first().click();
 const dialog=page.getByRole('dialog');
 await dialog.waitFor();
 assert.ok(await dialog.getByLabel('Task name').inputValue());
 assert.ok(await dialog.getByLabel('Instructions').inputValue());
 await page.reload();
 await page.getByRole('button',{name:'Unpin First project',exact:true}).waitFor();
 await page.getByRole('button',{name:'Unpin First project',exact:true}).click();
 await page.getByRole('button',{name:'Pin First project',exact:true}).waitFor();
 console.log('Project pin persistence, navigation and daily suggestions verified.');
}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
