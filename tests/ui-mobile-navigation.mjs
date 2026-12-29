import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-mobile-navigation-'));
process.env.WORKBENCH_DATA=dir;
process.env.WORKBENCH_VAULT_KEY=Buffer.alloc(32,1).toString('base64');
const {startServer}=await import('../server/index.mjs');
const server=startServer(0);await new Promise(r=>server.once('listening',r));
let browser;
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:800},userAgent:'Mozilla/5.0 (Linux; Android 15) GoodstuffAndroid'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>typeof window.goodstuffBack==='function'&&typeof window.goodstuffImeInsets==='function');
 assert.equal(await page.locator('.mobile-chat-mark img').getAttribute('src'),'/brand-mark.svg');
 assert.equal(await page.evaluate(()=>window.goodstuffBack()),false);
 const shortcuts=page.getByRole('navigation',{name:'Mobile shortcuts'});
 await page.getByRole('textbox',{name:'Message'}).focus();
 assert(await shortcuts.isVisible());
 await page.evaluate(()=>window.goodstuffImeInsets(30));
 assert.equal(await shortcuts.evaluate(el=>getComputedStyle(el).marginBottom),'-30px');
 await page.evaluate(()=>window.goodstuffImeInsets(0));
 await page.getByRole('button',{name:'Model and agent'}).click();
 await page.getByRole('dialog',{name:'Choose agent and model'}).waitFor();
 assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('goodstuff-modal-back',{cancelable:true}))),false);
 await page.getByRole('dialog',{name:'Choose agent and model'}).waitFor({state:'hidden'});
 await shortcuts.getByRole('button',{name:'Library'}).click();
 await page.getByRole('heading',{name:'Library',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.goodstuffBack()),true);
 await page.locator('.session-intro h1').waitFor({state:'attached'});
 assert.equal(await page.locator('.crumb').textContent(),'New session');
 await shortcuts.getByRole('button',{name:'Projects'}).click();
 await page.getByRole('heading',{name:'Projects',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.goodstuffBack()),true);
 await page.waitForFunction(()=>window.goodstuffBack()===false);
 assert.deepEqual(errors,[]);
 console.log('Mobile branding, focused dock, IME overlap and paired Back navigation passed.');
}finally{
 await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));
 fs.rmSync(dir,{recursive:true,force:true});
}
