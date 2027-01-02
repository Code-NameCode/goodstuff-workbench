import {_electron as electron} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-auth-window-'));
let app;
try{
 app=await electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),
  args:[process.cwd(),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 const page=await app.firstWindow();
 await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor({timeout:20000});
 const title=page.locator('.auth-titlebar');
 assert.equal(await title.evaluate(el=>getComputedStyle(el).getPropertyValue('-webkit-app-region')),'drag');
 const bounds=await app.evaluate(async({BrowserWindow})=>{
  const win=BrowserWindow.getAllWindows()[0];win.unmaximize();
  await new Promise(resolve=>setTimeout(resolve,500));
  win.setBounds({x:100,y:100,width:700,height:500});
  await new Promise(resolve=>setTimeout(resolve,500));
  return {resizable:win.isResizable(),bounds:win.getBounds(),normal:win.getNormalBounds(),maximized:win.isMaximized(),visible:win.isVisible()};
 });
 assert.equal(bounds.resizable,true);assert(Math.abs(bounds.bounds.width-700)<=4);
 await page.getByRole('button',{name:'Register'}).click();
 await page.getByRole('heading',{name:'Create an account'}).waitFor();
 await page.getByRole('button',{name:'Back to sign in'}).click();
 await page.getByRole('button',{name:'Forgot password?'}).click();
 await page.getByRole('heading',{name:'Reset password'}).waitFor();
 assert(await page.locator('.work-auth-screen').evaluate(el=>el.getBoundingClientRect().bottom>=0));
 await app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0];win.maximize();win.unmaximize();});
 console.log('Account title bar, native resize and account modes verified.');
}finally{
 await app?.close();
 fs.rmSync(dir,{recursive:true,force:true});
}
