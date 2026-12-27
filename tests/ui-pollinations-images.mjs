import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright-core';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pollinations-ui-'));
process.env.WORKBENCH_DATA=dir;
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/P9sAAAAASUVORK5CYII=','base64');
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input,options)=>String(input).startsWith('https://image.pollinations.ai/')
 ?new Response(png,{headers:{'content-type':'image/png'}}):originalFetch(input,options);
const {startServer}=await import('../server/index.mjs');
const server=startServer(0);await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 const projectResponse=await originalFetch(base+'/api/projects',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Image project'})});
 const project=await projectResponse.json();
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 const toggle=page.getByRole('button',{name:'Generate images'});
 await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('.composer.image-mode').count(),1);
 await page.getByLabel('Message',{exact:true}).fill('A fox in space');
 await page.getByRole('button',{name:'Generate image',exact:true}).click();
 await page.getByAltText('Generated image').waitFor();
 await page.getByRole('link',{name:'Download'}).waitFor();
 const state=await (await originalFetch(base+'/api/state')).json();
 const file=state.sessions.find(s=>s.projectId===project.id).messages.at(-1).files[0];
 assert.deepEqual(fs.readFileSync(path.join(project.path,file.projectFile)),png);
 await page.reload();
 await page.getByRole('button',{name:'A fox in space',exact:true}).first().click();
 await page.getByAltText('Generated image').waitFor();
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'Generate images'}).click();
 assert.equal(await page.locator('.composer.image-mode').count(),1);
 await page.getByRole('button',{name:'Generate images'}).click();
 assert.equal(await page.locator('.composer.image-mode').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Image toggle, inline preview, project save, reload and responsive host UI verified.');
}finally{await browser?.close();await new Promise(r=>server.close(r));globalThis.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});}
