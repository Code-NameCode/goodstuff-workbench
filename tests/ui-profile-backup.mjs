import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-backup-ui-'));
process.env.WORKBENCH_DATA=path.join(dir,'data');
const {startServer}=await import('../server/index.mjs');
const server=startServer(0);
await new Promise(resolve=>server.once('listening',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':chromium.executablePath()),headless:true});
 const page=await browser.newPage({acceptDownloads:true}),base='http://127.0.0.1:'+server.address().port;
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(base);await page.locator('#startup-splash').waitFor({state:'hidden'});
 await page.getByLabel('Open settings').click();await page.getByRole('button',{name:'Backup',exact:true}).click();
 await page.getByLabel('Backup password').fill('a strong backup password');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export Profile Data'}).click();
 const file=path.join(dir,'host.wbp');await (await download).saveAs(file);
 await page.locator('input[type=file]').setInputFiles(file);
 await page.getByLabel('Backup password').fill('a strong backup password');
 await page.getByRole('button',{name:'Import Profile Data'}).click();
 await page.getByRole('heading',{name:'Restore preview'}).waitFor();
 await page.getByRole('button',{name:'Confirm replacement'}).click();
 await page.getByText('Restore staged. Restart the Windows host to finish, then reload this page.').waitFor();
 assert.ok(fs.existsSync(process.env.WORKBENCH_DATA+'.profile-pending'));
 await page.goto(base+'/standalone/');await page.locator('#startup-splash').waitFor({state:'hidden'});
 const backup=page.getByRole('button',{name:'Backup',exact:true});
 if(!await backup.isVisible())await page.getByRole('button',{name:'Open menu'}).click();
 await backup.click();await page.getByLabel('Backup password').fill('a strong backup password');
 const localDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Export Profile Data'}).click();
 const localFile=path.join(dir,'device.wbp');await (await localDownload).saveAs(localFile);
 await page.locator('input[type=file]').setInputFiles(localFile);
 await page.getByLabel('Backup password').fill('a strong backup password');
 await page.getByRole('button',{name:'Import Profile Data'}).click();
 await page.getByRole('heading',{name:'Restore preview'}).waitFor();
 await page.getByRole('button',{name:'Confirm replacement'}).click();
 await page.reload();assert.deepEqual(errors,[]);
 console.log('Host and standalone backup export and restore previews passed.');
}finally{
 await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 fs.rmSync(dir,{recursive:true,force:true});fs.rmSync(process.env.WORKBENCH_DATA+'.profile-pending',{recursive:true,force:true});
}
