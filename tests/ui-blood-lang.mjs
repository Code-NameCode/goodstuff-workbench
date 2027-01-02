import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const data=fs.mkdtempSync(path.join(os.tmpdir(),'wb-blood-lang-'));
const project=path.join(data,'project');
fs.mkdirSync(project);
const file=path.join(project,'index.html');
fs.writeFileSync(file,'<!doctype html><h1>Theme fixture</h1>\n');
const git=(...args)=>execFileSync('git',args,{cwd:project,stdio:'pipe'});
git('init');
git('add','index.html');
git('-c','user.name=Workbench Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-m','Initial fixture');
fs.appendFileSync(file,'<p>Revised fixture</p>\n');
const at=new Date().toISOString();
fs.writeFileSync(path.join(data,'workspace.json'),JSON.stringify({
 projects:[{id:'project',name:'Theme fixture',path:project,created:at}],
 sessions:[{id:'session',projectId:'project',title:'Theme test session',agent:'pi',status:'completed',created:at,updated:at,
  messages:[{role:'user',text:'Read [the guide](https://example.org/guide).',at},{role:'assistant',text:'Theme fixture sample. [Source](https://example.org/source)',at}]}],
 schedules:[],tabs:[],settings:{}
}));
process.env.WORKBENCH_DATA=data;
const {authenticateWorkPage,startServer}=await import('./work-server-fixture.mjs');
const server=startServer(0);
await new Promise(resolve=>server.once('listening',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 const windowsChrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
 browser=await chromium.launch({executablePath:process.env.WB_TEST_CHROMIUM||(fs.existsSync(windowsChrome)?windowsChrome:undefined)});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await authenticateWorkPage(page);
 await page.goto(origin);
 const openAppearance=async()=>{
  await page.getByRole('button',{name:'Open settings'}).click();
  await page.getByRole('button',{name:'Appearance',exact:true}).click();
 };
 await openAppearance();
 const choose=name=>page.getByRole('button',{name:new RegExp('^'+name+'(?: Active)?$')}).click();
 const snapshot=()=>page.evaluate(async()=>{
  await document.fonts.ready;
  const root=document.documentElement;
  const style=getComputedStyle(root);
  const keys=['--bg','--side','--panel','--raised','--raise','--selected','--line','--text','--soft-text','--muted','--accent','--focus','--blue','--on-accent'];
  const panel=document.querySelector('.theme-settings');
  return {theme:root.dataset.theme||null,font:style.fontFamily,size:style.fontSize,
   box:[panel.offsetLeft,panel.offsetTop,panel.offsetWidth],colors:keys.map(key=>style.getPropertyValue(key).trim())};
 });
 const midnight=await snapshot();
 assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/fonts/blood-lang/')).length),0);
 await choose('Daylight');
 const daylight=await snapshot();
 await choose('Blood Lang');
 const blood=await snapshot();
 assert.equal(blood.theme,'blood-lang');
 assert.match(blood.font,/WB Blood OpenMono Kinky/);
 assert.equal(blood.size,midnight.size);
 assert(blood.colors.every(Boolean));
 assert.deepEqual(blood.colors.slice(0,3),['#0a0a0a','#0e0e0e','#151515']);
 const ratios=await page.evaluate(async()=>{
  const faces=await document.fonts.load('400 14px "WB Blood OpenMono Kinky"');
  if(!faces.length||faces.some(face=>face.status!=='loaded'))throw Error('Bundled theme reading font did not load');
  const style=getComputedStyle(document.documentElement);
  function luminance(hex){
   if(hex.length===4)hex='#'+[...hex.slice(1)].map(channel=>channel.repeat(2)).join('');
   return [1,3,5].map(index=>parseInt(hex.slice(index,index+2),16)/255)
    .map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4)
    .reduce((total,value,index)=>total+value*[.2126,.7152,.0722][index],0);
  }
  return [['--on-accent','--blood-primary'],['--on-accent','--blood-primary-hover'],['--muted','--selected'],['--accent','--selected']].map(pair=>{
   const [a,b]=pair.map(key=>luminance(style.getPropertyValue(key).trim()));
   return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
 });
 assert(ratios.every(value=>value>=4.5),JSON.stringify(ratios));
 const probe=await page.evaluateHandle(()=>{
  const button=document.createElement('button');
  button.type='button';
  button.className='primary';
  button.textContent='Contrast fixture';
  document.querySelector('.theme-settings').prepend(button);
  return button;
 });
 const button=probe.asElement();
 const buttonPaint=()=>button.evaluate(el=>{
  const {color,backgroundColor,filter}=getComputedStyle(el);
  return [color,backgroundColor,filter];
 });
 assert.deepEqual(await buttonPaint(),['rgb(255, 255, 255)','rgb(220, 31, 58)','none']);
 await button.hover();
 assert.deepEqual(await buttonPaint(),['rgb(255, 255, 255)','rgb(220, 38, 38)','none']);
 await button.evaluate(el=>el.remove());
 await page.getByLabel('Reading font').selectOption('Lato');
 assert.match((await snapshot()).font,/Lato/);
 await page.getByLabel('Reading font').selectOption('');
 await choose('Midnight');
 assert.deepEqual(await snapshot(),midnight);
 await choose('Daylight');
 assert.deepEqual(await snapshot(),daylight);
 await choose('Blood Lang');
 await page.setViewportSize({width:390,height:844});
 assert(await page.locator('.theme-settings').evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
 await page.setViewportSize({width:1440,height:900});
 await page.reload();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='blood-lang');
 console.log('Blood Lang persisted and existing presets restored. Contrast:',ratios.map(r=>r.toFixed(2)).join(', '));

 const recent=page.getByRole('button',{name:'Recent sessions',exact:true});
 if(await recent.getAttribute('aria-expanded')==='false')await recent.click();
 await page.getByRole('button',{name:'Theme test session',exact:true}).first().click();
 const paint=selector=>page.locator(selector).first().evaluate(el=>{
  const s=getComputedStyle(el);return [s.color,s.backgroundColor];
 });
 assert.deepEqual(await paint('.user-message-bubble'),['rgb(255, 255, 255)','rgb(220, 31, 58)']);
 assert.deepEqual(await paint('.user-message-bubble a'),['rgb(165, 16, 43)','rgb(255, 255, 255)']);
 assert.deepEqual(await paint('.message:not(.user) .message-markdown a'),['rgb(255, 255, 255)','rgb(220, 31, 58)']);
 await page.evaluate(()=>{delete document.documentElement.dataset.theme;});
 assert.notEqual((await paint('.user-message-bubble'))[1],'rgb(220, 31, 58)');
 await page.evaluate(()=>{document.documentElement.dataset.theme='blood-lang';});
 const openPanel=page.getByRole('button',{name:'Open workspace panel'});
 if(await openPanel.isVisible())await openPanel.click();
 const addPanel=async name=>{
  await page.getByRole('button',{name:'Add panel',exact:true}).click();
  await page.locator('.dropdown').getByRole('button',{name,exact:true}).click();
 };
 await addPanel('Artifacts');
 await page.locator('.artifact-row').filter({hasText:'index.html'}).click();
 await page.getByRole('button',{name:'Source',exact:true}).click();
 async function verifyOpenEditor(lines){
  await lines.waitFor();
  await lines.evaluate(el=>{el.dataset.themeTest='mounted';});
  const hasBloodFont=expected=>page.waitForFunction(on=>{
   const el=document.querySelector('[data-theme-test="mounted"]');
   return !!el&&getComputedStyle(el).fontFamily.includes('WB Blood Open Mono')===on;
  },expected);
  await hasBloodFont(true);
  await page.evaluate(()=>{delete document.documentElement.dataset.theme;});
  await hasBloodFont(false);
  await page.evaluate(()=>{document.documentElement.dataset.theme='blood-lang';});
  await hasBloodFont(true);
  await lines.evaluate(el=>{delete el.dataset.themeTest;});
 }
 await verifyOpenEditor(page.locator('.monaco-editor .view-lines').first());
 await addPanel('Changes');
 await page.getByRole('button',{name:'Source diff',exact:true}).click();
 await verifyOpenEditor(page.locator('.monaco-diff-editor .view-lines:visible').first());
 assert.deepEqual(errors,[]);
 console.log('Regular and diff Monaco editors switched fonts in place.');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
 fs.rmSync(data,{recursive:true,force:true});
}
