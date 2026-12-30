import {chromium} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-appearance-'));
let browser,server;
try{
 process.env.WORKBENCH_DATA=dir;
 process.env.WORKBENCH_VAULT_KEY=Buffer.alloc(32,1).toString('base64');
 const {startServer}=await import('../server/index.mjs');server=startServer(0);await new Promise(r=>server.once('listening',r));
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:'+server.address().port;
 console.log('Opening fixture');await page.goto(base);await page.locator('#startup-splash').waitFor({state:'hidden'});
 const api=(route,body)=>page.evaluate(async({route,body})=>{const response=await fetch('/api/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Error(JSON.stringify(result));return result;},{route,body});
 const design=await api('library',{kind:'designs',title:'Purple design',content:'---\ncolors:\n  primary: "#aa33bb"\nradius: 18px\n---\n# Purple'});
 const prompt=await api('library',{kind:'prompts',title:'Review prompt',content:'Review the attached design.'});
 console.log('Appearance screen');await page.getByRole('button',{name:'Open settings',exact:true}).click();await page.getByRole('button',{name:'Appearance',exact:true}).click();
 await page.getByRole('button',{name:'Lato The quick brown fox',exact:false}).click();
 await page.getByRole('group',{name:'Composer width'}).getByRole('button',{name:'Wide',exact:true}).click();
 await page.getByRole('group',{name:'Chat width'}).getByRole('button',{name:'Small',exact:true}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--composer-width')),'1440px');
 for(const composer of ['Small','Medium','Wide'])for(const chat of ['Small','Medium','Wide']){
  await page.getByRole('group',{name:'Composer width'}).getByRole('button',{name:composer,exact:true}).click();
  await page.getByRole('group',{name:'Chat width'}).getByRole('button',{name:chat,exact:true}).click();
  const sizes={Small:'680px',Medium:'940px',Wide:'1440px'};
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--composer-width')),sizes[composer]);
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--chat-width')),sizes[chat]);
 }

 await page.getByRole('button',{name:'Create custom theme'}).click();await page.getByLabel('Theme name').fill('Purple');await page.getByLabel('Accent color hex').fill('#aa33bb');await page.getByRole('button',{name:'Save and apply'}).click();
 assert((await page.evaluate(()=>document.documentElement.style.getPropertyValue('--session-glow'))).includes('%23aa33bb'));
 await page.reload();console.log('Appearance screen');await page.getByRole('button',{name:'Open settings',exact:true}).click();await page.getByRole('button',{name:'Appearance',exact:true}).click();
 assert.equal(await page.getByLabel('Reading font').inputValue(),'Lato');
 await page.evaluate(()=>document.fonts.load('16px Lato'));assert(await page.evaluate(()=>document.fonts.check('16px Lato')));
 await page.getByRole('button',{name:'Reset to default',exact:true}).click();assert.equal(await page.getByLabel('Reading font').inputValue(),'');assert.equal(await page.getByRole('button',{name:'Purple',exact:false}).count()>0,true);
 await page.getByRole('button',{name:'Providers',exact:true}).click();await page.getByRole('button',{name:'+ Add provider',exact:true}).click();fs.mkdirSync('screenshots/appearance-update',{recursive:true});await page.screenshot({path:'screenshots/appearance-update/provider-chooser.png'});await page.locator('.provider-preset-card').first().click();await page.getByRole('button',{name:'Continue to models'}).click();await page.getByLabel('Selected model IDs').fill('fixture-model');await page.getByRole('button',{name:'Save provider',exact:true}).click();await page.getByText('Provider saved.',{exact:true}).waitFor();
 fs.mkdirSync('screenshots/appearance-update',{recursive:true});await page.screenshot({path:'screenshots/appearance-update/providers.png'});
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click();await page.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:'Library',exact:true}).click();await page.getByRole('navigation',{name:'Library sections'}).getByRole('button',{name:'Designs.md',exact:true}).click();await page.getByRole('button',{name:'Purple design',exact:false}).click();await page.frameLocator('iframe[title="Design sample preview"]').getByRole('heading',{name:'A space for thoughtful work.'}).waitFor();await page.screenshot({path:'screenshots/appearance-update/design-preview.png'});
 await page.getByRole('button',{name:'New Session',exact:true}).first().click();
 await page.getByRole('button',{name:'Add to message',exact:true}).click();assert.equal(await page.getByText('Connected plugins',{exact:true}).count(),0);
 await page.locator('.composer-add-menu').getByRole('button',{name:'Prompts',exact:true}).click();await page.getByRole('button',{name:'Review prompt',exact:true}).click();await page.waitForFunction(text=>document.querySelector('textarea[aria-label=Message]')?.value.includes(text),prompt.content);
 await page.getByRole('button',{name:'Add to message',exact:true}).click();await page.screenshot({path:'screenshots/appearance-update/plus-menu.png'});await page.locator('.composer-add-menu').getByRole('button',{name:'DESIGN.md',exact:true}).click();await page.getByRole('button',{name:'Purple design',exact:true}).click();await page.locator('.attachment-list').getByRole('button',{name:'Purple design ×'}).waitFor();
 // Return a newly created session while every state refresh still omits it.
 let post;
 await page.route('**/api/sessions',async route=>{post=route.request().postDataJSON();await route.fulfill({json:{id:'fixture-session',projectId:null,agent:'pi',model:'',mode:'build',title:'Sent fixture',status:'running',created:new Date().toISOString(),messages:[{role:'user',text:post.prompt,at:new Date().toISOString()}]}});});
 await page.getByRole('button',{name:'Send message',exact:true}).click();await page.locator('.chat-page:not(.fresh)').waitFor();assert.deepEqual(post.libraryIds,[design.id]);
 await page.waitForTimeout(300);assert.equal(await page.locator('.chat-page.fresh').count(),0);
 // Widths remain constrained to the available phone screen.
 await page.setViewportSize({width:390,height:760});assert(await page.locator('.composer').evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth));
 await page.screenshot({path:'screenshots/appearance-update/mobile-chat.png'});
 assert.deepEqual(errors,[]);console.log('Appearance, reset, provider wizard, Library selection, delayed session state, and mobile layout passed.');
}catch(e){console.error(e);throw e;}finally{await browser?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}}
