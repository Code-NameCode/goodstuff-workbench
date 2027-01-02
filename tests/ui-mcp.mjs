import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const data=fs.mkdtempSync(path.join(os.tmpdir(),'wb-mcp-ui-'));
const fixture=fileURLToPath(new URL('./fixtures/mcp-server.mjs',import.meta.url));
fs.writeFileSync(path.join(data,'mcp.json'),JSON.stringify({mcpServers:{
 fixture:{command:process.execPath,args:[fixture],env:{MCP_FIXTURE_SECRET:'ui-secret-123'}}
}}));
process.env.WORKBENCH_DATA=data;
const {authenticateWorkPage,startServer}=await import('./work-server-fixture.mjs');
const server=startServer(0);
await new Promise(resolve=>server.once('listening',resolve));
let browser;
try{
 const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
 browser=await chromium.launch({executablePath:process.env.WB_TEST_CHROMIUM||(fs.existsSync(chrome)?chrome:undefined)});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await authenticateWorkPage(page);
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByRole('button',{name:'Open settings'}).click();
 await page.getByRole('button',{name:'MCP Servers',exact:true}).click();
 await page.getByRole('button',{name:'Connect',exact:true}).click();
 const echo=page.locator('.mcp-tool').filter({hasText:'echo'});
 await echo.getByRole('checkbox',{name:'Enable for Pi'}).click();
 await echo.locator('input:checked').first().waitFor();
 await echo.getByRole('checkbox',{name:'Allow in plan mode'}).click();
 await echo.locator('input:checked').nth(1).waitFor();
 await page.getByRole('button',{name:'guide',exact:true}).click();
 await page.locator('.mcp-preview').getByText(/Fixture resource/).waitFor();
 await page.getByRole('button',{name:'Close preview'}).click();
 await page.getByRole('button',{name:'greet',exact:true}).click();
 await page.locator('.mcp-prompt input').fill('Ada');
 await page.getByRole('button',{name:'Preview prompt'}).click();
 await page.locator('.mcp-preview').getByText(/Hello Ada/).waitFor();
 await page.getByRole('button',{name:'Insert into message'}).click();
 await page.getByRole('textbox',{name:'Message'}).waitFor();
 assert.match(await page.getByRole('textbox',{name:'Message'}).inputValue(),/Hello Ada/);
 assert.deepEqual(errors,[]);
 console.log('MCP settings, permissions, resource and prompt previews passed.');
}finally{
 await fetch('http://127.0.0.1:'+server.address().port+'/api/mcp/disconnect',{
  method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1:'+server.address().port},body:JSON.stringify({server:'fixture'})
 }).catch(()=>{});
 await browser?.close();
 server.closeAllConnections();
 await new Promise(resolve=>server.close(resolve));
 try{fs.rmSync(data,{recursive:true,force:true,maxRetries:10,retryDelay:150});}catch(e){console.warn('Fixture cleanup:',e.code);}
}
