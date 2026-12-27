import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';

const root=path.resolve('dist/standalone');
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'Open workspace panel'}).click();
 async function create(button,name){await page.getByRole('button',{name:button,exact:true}).click();await page.getByLabel('Item name').fill(name);await page.getByRole('button',{name:'Save',exact:true}).click();}
 await create('New folder','src');await create('New file','main.js');
 await page.getByLabel('File contents').fill('const value = 1;');
 await page.getByRole('button',{name:'Save file'}).click();
 await page.getByRole('button',{name:'Rename',exact:true}).click();
 await page.getByLabel('Item name').fill('app.js');await page.getByRole('button',{name:'Save',exact:true}).click();
 await page.reload();await page.getByRole('button',{name:'Open workspace panel'}).click();
 await page.getByRole('button',{name:'src',exact:true}).click();
 await page.getByRole('button',{name:'app.js',exact:true}).click();
 assert.equal(await page.getByLabel('File contents').inputValue(),'const value = 1;');
 await page.getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByRole('button',{name:'Delete permanently'}).click();
 assert.deepEqual(errors,[]);
 console.log('Standalone file creation, editing, rename, persistence and deletion verified.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
