import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-zai-favorites-'));
let app;
try{
 app=await electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),
  args:[process.cwd(),'--user-data-dir='+path.join(dir,'electron')],
  env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 await page.locator('#startup-splash').waitFor({state:'hidden',timeout:20000});
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'Providers',exact:true}).click();
 await page.getByRole('button',{name:'Add provider'}).click();
 await page.getByLabel('Preset').selectOption('zai-coding');
 assert.equal(await page.getByLabel('Base URL').inputValue(),'https://api.z.ai/api/coding/paas/v4');
 assert.equal(await page.getByLabel(/Model IDs/).inputValue(),'glm-5.4');
 await page.getByRole('button',{name:'Save provider'}).click();
 await page.getByText('Z.ai Coding Plan',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Back to chat'}).click();
 const trigger=page.getByRole('button',{name:'Model and agent'});
 await trigger.click();
 await page.getByRole('button',{name:'Favorite Z.ai Coding Plan · glm-5.4'}).click();
 await page.getByRole('button',{name:'Z.ai Coding Plan · glm-5.4',exact:true}).click();
 await trigger.click();
 assert.equal(await page.getByRole('button',{name:'Favorites',exact:true}).getAttribute('aria-pressed'),'true');
 await page.getByRole('button',{name:'All models',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'All models',exact:true}).getAttribute('aria-pressed'),'true');
 console.log('Z.ai Coding Plan and favorite selector verified.');
}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
