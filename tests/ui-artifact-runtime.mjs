import {chromium} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-artifact-ui-'));
let browser,server;
try{
 process.env.WORKBENCH_DATA=dir;
 const {startServer}=await import('../server/index.mjs');
 server=startServer(0);await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const post=async(route,data)=>{
  const r=await fetch(base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await r.json();assert(r.ok,JSON.stringify(result));return result;
 };
 const project=await post('projects',{name:'Artifact fixture'});
 fs.mkdirSync(path.join(project.path,'assets'));
 fs.writeFileSync(path.join(project.path,'index.html'),'<link rel="stylesheet" href="assets/main.css"><div id="result">Waiting</div><script type="module" src="assets/main.js"></script>');
 fs.writeFileSync(path.join(project.path,'assets','main.css'),'@import "./theme.css";');
 fs.writeFileSync(path.join(project.path,'assets','theme.css'),'#result{color:rgb(12, 34, 56)}');
 fs.writeFileSync(path.join(project.path,'assets','main.js'),'import {value} from "./value.js";document.querySelector("#result").textContent=value;');
 fs.writeFileSync(path.join(project.path,'assets','value.js'),'export const value="Rendered";');
 const grant=await post('artifact-preview',{projectId:project.id,file:'index.html',content:fs.readFileSync(path.join(project.path,'index.html'),'utf8')});
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':chromium.executablePath()),headless:true});
 const page=await browser.newPage();await page.goto(base);
 await page.evaluate(url=>{const frame=document.createElement('iframe');frame.id='fixture';frame.sandbox='allow-scripts';frame.src=url;document.body.append(frame);},grant.url);
 const result=page.frameLocator('#fixture').locator('#result');
 await result.getByText('Rendered').waitFor({timeout:10000});
 assert.equal(await result.evaluate(el=>getComputedStyle(el).color),'rgb(12, 34, 56)');
 await post('artifact-preview/close',{token:grant.token});
 await page.locator('.composer').evaluate(el=>{
  const transfer=new DataTransfer();
  transfer.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'],'diagram.svg',{type:'image/svg+xml'}));
  el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
 });
 await page.getByRole('button',{name:'diagram.svg ×'}).waitFor();
 await post('library',{kind:'designs',title:'Design fixture',content:'---\ncolors:\n  primary: "#123456"\n---\n# Design details\n\n| Name | Value |\n| --- | --- |\n| Space | 8 |'});
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click();await page.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:'Library',exact:true}).click();
 await page.getByRole('navigation',{name:'Library sections'}).getByRole('button',{name:'Designs.md'}).click();
 await page.getByRole('button',{name:/Design fixture/}).click();
 await page.getByText('colors.primary').waitFor();
 await page.getByRole('heading',{name:'Design details'}).waitFor();
 assert.equal(await page.locator('.design-swatch').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(18, 52, 86)');
 console.log('Sandboxed linked assets, SVG drops and DESIGN.md rendering passed.');
}finally{
 await browser?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
 fs.rmSync(dir,{recursive:true,force:true});
}
