import {_electron as electron} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

// Uses only fictional fixture data. Screenshots are suitable for launcher listings.
const output=path.resolve('screenshots/launcher');
fs.mkdirSync(output,{recursive:true});
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-launcher-'));
const project=path.join(dir,'Website Studio');fs.mkdirSync(project);
fs.writeFileSync(path.join(project,'README.md'),'# Website Studio\n\nA sample responsive website project.\n');
fs.writeFileSync(path.join(project,'index.html'),`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#10241d;color:#e6fff2;font-family:system-ui}header{padding:24px 8%;border-bottom:1px solid #315347;font-weight:700}main{padding:10% 8%}h1{font-size:clamp(32px,6vw,76px);line-height:1.05;max-width:720px}p{color:#b8d7c6;line-height:1.6}button{background:#65dfae;border:0;padding:12px 20px;border-radius:8px;color:#10241d;font-weight:bold}</style>
</head><body><header>Studio North</header><main><small>DESIGN &amp; DEVELOPMENT</small><h1>Digital experiences, thoughtfully built.</h1><p>A responsive project preview in Goodstuff-Work.</p><button>Explore the studio</button></main></body></html>`);
const at=new Date().toISOString();
fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify({
 projects:[{id:'studio',name:'Website Studio',path:project,description:'Responsive website workspace',created:at}],
 sessions:[{id:'session',projectId:'studio',title:'Review the landing page',agent:'pi',status:'completed',created:at,updated:at,messages:[
  {role:'user',text:'Review the landing page for mobile responsiveness.',at},
  {role:'assistant',at,text:'The landing page uses responsive typography and flexible spacing. The layout adapts well to narrow screens.\n\n**Recommended next step**\n\nTest the navigation and touch targets at phone widths.',events:[
   {id:'read',type:'tool',label:'read',status:'completed',detail:'index.html'},
   {id:'search',type:'tool',label:'grep',status:'completed',detail:'viewport'}
  ],parts:[{type:'activity',id:'read'},{type:'activity',id:'search'},{type:'text',id:'reply',text:'The landing page uses responsive typography and flexible spacing. The layout adapts well to narrow screens.\n\n**Recommended next step**\n\nTest the navigation and touch targets at phone widths.'}]}
 ]}],schedules:[],tabs:[],settings:{},connections:[]
}));
let app;
try{
 const packaged=process.env.WB_TEST_PACKAGED==='1';
 const executablePath=path.resolve(packaged?'release/win-unpacked/Goodstuff-Work.exe':'node_modules/electron/dist/electron.exe');
 app=await electron.launch({executablePath,args:[...(packaged?[]:[process.cwd()]),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 let page=await app.firstWindow();
 await page.setViewportSize({width:1920,height:1080});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.locator('#startup-splash').waitFor({state:'hidden',timeout:15000});
 await page.getByText('What are we working on?').waitFor();
 const shot=async name=>{await page.waitForTimeout(300);await page.screenshot({path:path.join(output,name+'.png')});};
 await shot('01-new-session');
 await page.getByRole('button',{name:'Review the landing page',exact:true}).first().click();
 await page.getByText('The landing page uses responsive typography',{exact:false}).waitFor();
 await shot('02-chat');
 await page.getByRole('button',{name:'Open workspace panel'}).click();
 await page.getByRole('button',{name:'Add panel',exact:true}).click();
 await page.locator('.dropdown button').filter({hasText:'Artifacts'}).click();
 await page.locator('.artifact-row').filter({hasText:'index.html'}).click();
 await page.locator('.artifact-preview').getByRole('button',{name:'Mobile',exact:true}).click();
 await page.frameLocator('iframe[title="index.html"]').getByText('Studio North').waitFor();
 await shot('03-mobile-artifact');
 const artifact=page.locator('.artifact-preview');
 await artifact.getByRole('button',{name:'Full screen'}).click();
 await artifact.getByRole('button',{name:'Desktop',exact:true}).click();
 await shot('05-desktop-artifact');
 await artifact.getByRole('button',{name:'Exit full screen'}).click();
 await page.getByRole('button',{name:'Collapse panel'}).click();
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'Appearance',exact:true}).click();
 await page.getByRole('button',{name:'Create custom theme'}).click();
 await page.getByLabel('Theme name').fill('Ocean');
 await page.getByLabel('Background color',{exact:true}).fill('#102030');
 await page.getByLabel('Accent color hex').fill('#80caff');
 await page.getByLabel(/Font size/).fill('16');
 await page.getByRole('button',{name:'Save and apply'}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--bg')),'#102030');
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 await shot('04-custom-theme');
 await app.close();
 app=await electron.launch({executablePath,args:[...(packaged?[]:[process.cwd()]),'--user-data-dir='+path.join(dir,'electron')],env:{...process.env,WORKBENCH_DATA:dir,WORKBENCH_PORT:'0'}});
 page=await app.firstWindow();
 page.on('pageerror',e=>errors.push(e.message));
 await page.locator('#startup-splash').waitFor({state:'hidden',timeout:15000});
 assert.equal(await page.evaluate(()=>document.documentElement.style.fontSize),'16px');
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'Appearance',exact:true}).click();
 await page.getByRole('button',{name:/Midnight/}).click();
 await page.getByRole('button',{name:/Ocean/}).waitFor();
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByRole('button',{name:/Ocean/}).waitFor({state:'hidden'});
 await page.getByRole('button',{name:/Daylight/}).click();
 await page.getByRole('button',{name:'Back to chat'}).click();
 await page.setViewportSize({width:1920,height:1080});
 await shot('06-daylight');
 assert.deepEqual(errors,[]);
 console.log('Theme UI and launcher screenshots passed:',output);
}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
