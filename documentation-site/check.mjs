import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';

const here=path.dirname(fileURLToPath(import.meta.url)), root=path.dirname(here), dist=path.join(here,'dist');
execFileSync(process.execPath,[path.join(here,'inventory.mjs'),'--check'],{cwd:root,stdio:'pipe'});
assert.equal(fs.readFileSync(path.join(dist,'readdoc.md'),'utf8'),fs.readFileSync(path.join(root,'readdoc.md'),'utf8'),'Built Markdown is stale');
const pages=fs.readdirSync(dist).filter(f=>f.endsWith('.html'));
assert.equal(pages.length,8,'Expected eight static pages');
let links=0;
for(const page of pages){
  const html=fs.readFileSync(path.join(dist,page),'utf8');
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,'Duplicate IDs in '+page);
  for(const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)){
    const value=m[1];
    if(/^(?:https?:|mailto:|data:)/.test(value))continue;
    const [file,hash]=value.split('#'), target=file||page;
    assert.ok(fs.existsSync(path.join(dist,target)),'Missing '+target+' from '+page);
    if(hash){
      const contents=fs.readFileSync(path.join(dist,target),'utf8');
      assert.ok(contents.includes('id="'+hash+'"'),'Missing anchor '+value+' from '+page);
    }
    links++;
  }
}
const indexFile=fs.readFileSync(path.join(dist,'search-index.js'),'utf8');
const index=JSON.parse(indexFile.slice('window.DOC_INDEX='.length,-1));
for(const item of index){
  const [page,hash]=item.url.split('#');
  assert.ok(fs.readFileSync(path.join(dist,page),'utf8').includes('id="'+hash+'"'),'Invalid search target '+item.url);
}
const markdown=fs.readFileSync(path.join(root,'readdoc.md'),'utf8');
const html=pages.map(p=>fs.readFileSync(path.join(dist,p),'utf8')).join('\n');
for(const m of markdown.matchAll(/\x60(\/api\/[\w/:-]+|WORKBENCH_[A-Z_]+|npm (?:run |test|ci|start)[^\x60\n]*)\x60/g)){
  assert.ok(html.includes(m[1]),'Missing Markdown reference in site: '+m[1]);
}
console.log('Checked '+pages.length+' pages, '+links+' local links and '+index.length+' search targets.');

if(process.argv.includes('--browser')){
  const {chromium}=await import('playwright-core');
  const position=process.argv.indexOf('--browser');
  const executablePath=process.argv[position+1]&&!process.argv[position+1].startsWith('--')?process.argv[position+1]:undefined;
  const browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}}), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(path.join(dist,'section-2.html')).href);
    await page.locator('.diagram svg').waitFor();
    assert.ok(await page.evaluate(()=>!!window.mermaid),'Bundled Mermaid runtime did not load');
    assert.ok(await page.locator('svg#doc-diagram-0').count(),'Mermaid did not render the diagram');
    await page.getByRole('button',{name:'Zoom in'}).click();
    await page.getByRole('button',{name:'Reset'}).click();
    await page.keyboard.press('Control+k');
    await page.locator('#search-input').fill('WORKBENCH_VAULT_KEY');
    await page.locator('#search-results a').first().waitFor();
    assert.ok(await page.locator('#search-results mark').count());
    await page.keyboard.press('Escape');
    await page.goto(pathToFileURL(path.join(dist,'section-5.html')).href);
    await page.getByRole('tablist').waitFor();
    await page.getByRole('tab').nth(1).click();
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Sections'}).click();
    assert.equal(await page.locator('#menu').getAttribute('aria-expanded'),'true');
    assert.deepEqual(errors,[],'Browser errors');
    console.log('Browser interaction checks passed.');
  }finally{await browser.close();}
}
