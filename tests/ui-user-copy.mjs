import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-user-copy-'));
const fixture=http.createServer((req,res)=>{
 res.writeHead(200,{'Content-Type':'text/event-stream'});
 res.end('data: [DONE]\n\n');
});
await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
let app;
try{
 app=await electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),
  args:[process.cwd(),'--user-data-dir='+path.join(dir,'electron')],
  env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 await page.locator('#startup-splash').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'Providers',exact:true}).click();
 await page.getByRole('button',{name:'Add provider'}).click();
 await page.getByLabel('Provider ID').fill('fixture');
 await page.getByLabel('Display name').fill('Fixture');
 await page.getByLabel('Base URL').fill('http://127.0.0.1:'+fixture.address().port+'/v1');
 await page.getByLabel(/Model IDs/).fill('fixture');
 await page.getByRole('button',{name:'Save provider'}).click();
 await page.getByText('Fixture',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Back to chat'}).click();
 await page.getByRole('button',{name:'Model and agent'}).click();
 await page.getByRole('button',{name:'Fixture · fixture',exact:true}).click();
 const input=page.getByRole('textbox',{name:'Message'});
 await input.fill('Copy this message');await input.press('Enter');
 const user=page.locator('article.message.user').last();
 await user.locator('.user-message-bubble').waitFor();
 const outer=await user.evaluate(el=>{const style=getComputedStyle(el);return {background:style.backgroundColor,padding:style.padding,border:style.borderTopWidth};});
 assert.deepEqual(outer,{background:'rgba(0, 0, 0, 0)',padding:'0px',border:'0px'});
 assert.equal(await user.locator('.user-message-bubble').getByRole('button',{name:'Copy message'}).count(),0);
 await user.getByRole('button',{name:'Copy message'}).click();
 await user.getByRole('button',{name:'Copied'}).waitFor();
 console.log('User message copy button is outside the bubble and works.');
}finally{await app?.close();fixture.closeAllConnections();await new Promise(resolve=>fixture.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
