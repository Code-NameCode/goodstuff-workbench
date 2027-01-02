import {chromium} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-research-ui-'));
let browser,server;
try{
 process.env.WORKBENCH_DATA=dir;
 process.env.WORKBENCH_VAULT_KEY=Buffer.alloc(32,7).toString('base64');
 delete process.env.BRAVE_SEARCH_API_KEY;
 const {startServer,authenticateWorkPage}=await import('./work-server-fixture.mjs');
 server=startServer(0);await new Promise(resolve=>server.once('listening',resolve));
 const binary=process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':chromium.executablePath());
 browser=await chromium.launch({executablePath:binary,headless:true});
 const page=await browser.newPage();
 await authenticateWorkPage(page);
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#startup-splash').waitFor({state:'hidden'});
 const api=(route,method='GET',body)=>page.evaluate(async({route,method,body})=>{
  const res=await fetch('/api/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!res.ok)throw Error(await res.text());return res.json();
 },{route,method,body});
 const project=await api('projects','POST',{name:'Research UI fixture'});
 await api('providers','POST',{id:'fixture',name:'Fixture',api:'openai-completions',baseUrl:'http://127.0.0.1:12345/v1',models:[{id:'model'}]});
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click();await page.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:'Deep Research',exact:true}).click();
 await page.getByLabel('Research workspace').selectOption(project.id);
 await page.getByRole('button',{name:'Settings & templates'}).click();
 await page.getByLabel('Brave Search API key').fill('fixture-search-key');
 await page.getByRole('button',{name:'Save search key and select Brave'}).click();
 await page.getByText('Search queries are sent to Brave.').waitFor();
 await page.getByLabel('Search provider').selectOption('duckduckgo');
 await page.getByText('Search queries are sent to DuckDuckGo.',{exact:false}).waitFor();
 await page.getByLabel('Template name').fill('My research layout');
 await page.getByLabel('Import Markdown template').setInputFiles({name:'layout.md',mimeType:'text/markdown',buffer:Buffer.from('# {{title}}\n\n## Findings\n{{findings}}\n\n## Summary\n{{summary}}\n\n## Limits\n{{limitations}}\n\n## Sources\n{{sources}}')});
 await page.getByRole('button',{name:'Save template'}).click();
 await page.waitForFunction(async()=>{const modes=await (await fetch('/api/research/templates')).json();return modes.find(m=>m.id==='deep').versions[0].name==='My research layout';});
 const modes=await api('research/templates');
 assert.equal(modes.find(m=>m.id==='deep').versions[0].name,'My research layout');
 assert.match(modes.find(m=>m.id==='deep').versions[0].markdown,/## Findings/);
 assert.equal(modes.find(m=>m.id==='quick').versions[0].name,'Quick Research');
 await page.getByRole('button',{name:'Close settings'}).click();
 let report;
 await page.route('**/api/research**',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname==='/api/research'&&request.method()==='POST'){
   const input=request.postDataJSON();
   report={id:'fixture-run',projectId:project.id,question:input.question,mode:input.mode,status:'running',stage:'Verifying claims',agent:'verifier',round:1,
    usage:{searches:2,documents:1,modelCalls:5},template:{format:'goodstuff-v1'},report:'![Goodstuff Work: Deep Research](deep-banner.svg)\n\n# Research result\n\nA supported finding [S1](https://example.org/study).',
    claims:[{id:'c1',text:'A supported finding',sourceId:'S1',quote:'A supporting passage.'}],
    sources:[{id:'S1',title:'Study',url:'https://example.org/study',retrieved:'2026-01-01'}]};
   return route.fulfill({json:report});
  }
  if(url.pathname==='/api/research'&&request.method()==='GET')return route.fulfill({json:report?[report]:[]});
  if(url.pathname==='/api/research/run'&&request.method()==='GET'&&report)return route.fulfill({json:report});
  return route.continue();
 });
 assert.equal(await page.getByRole('button',{name:'Start research'}).isDisabled(),true);
 await page.getByPlaceholder('What would you like to investigate?').fill('What is the evidence?');
 await page.getByRole('button',{name:'Start research'}).click();
 await page.getByText('Active agent · Evidence verifier').waitFor();
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click();await page.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:'Inbox',exact:true}).click();
 await page.getByRole('button',{name:'Workspace tools',exact:true}).click();await page.getByRole('navigation',{name:'Workspace tools'}).getByLabel('1 research runs active').waitFor({timeout:25000});
 report.status='completed';report.stage='Complete';
 await page.getByRole('navigation',{name:'Workspace tools'}).getByRole('button',{name:/Deep Research/}).click();
 await page.getByLabel('All research runs').selectOption(report.id);
 await page.getByRole('heading',{name:'Research result'}).waitFor();
 await page.getByAltText('Goodstuff Work: Deep Research').waitFor();
 await page.waitForFunction(()=>{const image=document.querySelector('.research-banner');return image?.complete&&image.naturalWidth>0;});
 await page.getByText('Verified passages (1)').click();
 await page.getByText('A supporting passage.').waitFor();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export Markdown'}).click();
 assert.match((await download).suggestedFilename(),/\.md$/);
 console.log('Deep Research browser UI and template persistence passed.');
}finally{
 await browser?.close();
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
