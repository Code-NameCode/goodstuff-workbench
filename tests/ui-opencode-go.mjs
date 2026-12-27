import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-go-ui-'));
let app;
try{
 const packaged=process.env.WB_TEST_PACKAGED==='1';
 app=await electron.launch({executablePath:path.resolve(packaged?'release/win-unpacked/Goodstuff-Work.exe':'node_modules/electron/dist/electron.exe'),args:[...(packaged?[]:[process.cwd()]),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 await page.locator('#startup-splash').waitFor({state:'hidden',timeout:20000});
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'Providers',exact:true}).click();
 await page.getByRole('button',{name:'Add provider'}).click();
 await page.getByLabel('Preset').selectOption('opencode-go');
 await page.getByText(/models found\./).waitFor({timeout:25000});
 const ids=await page.getByLabel('Model IDs, one per line').inputValue();
 assert.ok(ids.includes('\n'));
 await page.getByLabel('API key').fill('fixture-key');
 await page.getByRole('button',{name:'Save provider'}).click();
 await page.getByRole('button',{name:'Add provider'}).waitFor();
 await page.getByText('OpenCode Go',{exact:true}).waitFor();
 await page.getByText('opencode-go · '+ids.split('\n').length+' models · Enabled',{exact:true}).waitFor();
 const catalog=await page.evaluate(()=>fetch('/api/providers').then(r=>r.json()));
 assert.equal(catalog.providers.find(p=>p.id==='opencode-go').models.length,ids.split('\n').length);
 console.log('OpenCode Go automatic desktop discovery passed.');
}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
