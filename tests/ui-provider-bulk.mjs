import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-bulk-ui-'));
const packaged=process.env.WB_TEST_PACKAGED==='1';
const launch=()=>electron.launch({executablePath:path.resolve(packaged?'release/win-unpacked/Goodstuff-Work.exe':'node_modules/electron/dist/electron.exe'),args:[...(packaged?[]:[process.cwd()]),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
let app;
try{
 app=await launch();let page=await app.firstWindow();
 await page.locator('#startup-splash').waitFor({state:'hidden',timeout:20000});
 await page.route('**/api/providers/discover',route=>route.fulfill({json:{models:Array.from({length:650},(_,i)=>({id:'vendor/model+'+i,name:'Model '+i,contextWindow:128000,maxTokens:8192,reasoning:false}))}}));
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'Providers',exact:true}).click();
 await page.getByRole('button',{name:'Add provider'}).click();
 await page.getByLabel('Preset').selectOption('opencode-go');
 await page.getByText('650 models found.').waitFor();
 await page.getByLabel('API key').fill('fixture-secret');
 await page.getByRole('button',{name:'Save provider'}).click();
 await page.getByText('Provider saved with 650 models.').waitFor();
 await app.close();app=await launch();page=await app.firstWindow();
 await page.locator('#startup-splash').waitFor({state:'hidden',timeout:20000});
 const result=await page.evaluate(async()=>({catalog:await (await fetch('/api/providers')).json(),models:await (await fetch('/api/composer/models?agent=pi')).json()}));
 assert.equal(result.catalog.providers[0].models.length,650);
 assert.equal(result.models.models.length,650);
 console.log('650 models saved and available after desktop restart.');
}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
