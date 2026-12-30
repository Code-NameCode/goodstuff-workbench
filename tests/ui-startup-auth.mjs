import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'work-startup-'));
process.env.WORKBENCH_DATA=dir;
let server,browser;
try{
 const {startServer}=await import('./work-server-fixture.mjs');
 server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':chromium.executablePath());
 browser=await chromium.launch({executablePath,headless:true});
 await Promise.all(['/', '/standalone/'].map(async route=>{
  const page=await browser.newPage();
  try{
   await page.goto(base+route);
   await page.locator('#startup-splash').waitFor({state:'detached',timeout:12000});
   await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
   assert.equal(await page.locator('#root').evaluate(el=>el.inert),false);
   if(process.env.AUTH_SCREENSHOT_DIR&&route==='/'){
    await page.setViewportSize({width:1280,height:800});
    await page.screenshot({path:path.join(process.env.AUTH_SCREENSHOT_DIR,'auth-desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(process.env.AUTH_SCREENSHOT_DIR,'auth-mobile.png')});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   }
   await page.getByRole('button',{name:'Show password'}).click();
   assert.equal(await page.locator('#work-password').getAttribute('type'),'text');
   await page.getByRole('button',{name:'Hide password'}).click();
   await page.getByRole('button',{name:'Forgot password?'}).click();
   await page.getByRole('heading',{name:'Reset password'}).waitFor();
   await page.getByRole('button',{name:'Back to sign in'}).click();
   await page.getByRole('button',{name:'Register',exact:true}).click();
   await page.getByRole('heading',{name:'Create an account'}).waitFor();
  }finally{await page.close();}
 }));
 const page=await browser.newPage();
 await page.addInitScript(()=>localStorage.setItem('goodstuff-work-auth-v1',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600})));
 await page.route('https://diwtjaovzjvwsytgtgna.supabase.co/**',route=>route.abort('failed'));
 await page.goto(base);
 await page.locator('#startup-splash').waitFor({state:'detached',timeout:12000});
 await page.getByRole('heading',{name:'Verification unavailable'}).waitFor();
 assert.equal(await page.locator('#root').evaluate(el=>el.inert),false);
 await page.close();
 console.log('Fresh desktop and standalone login, registration and offline startup passed.');
}finally{
 await browser?.close();
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 fs.rmSync(dir,{recursive:true,force:true});
}
