import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Configuration is scoped to the child process and removed when its turn ends.
export function browserProviderConfig(kind,url,token,tabGrant){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-browser-'));
 const env={};
 if(url)Object.assign(env,{GOODSTUFF_BROWSER_TOKEN:token,GOODSTUFF_BROWSER_URL:url});
 const args=[];
 const script=path.join(dir,'browser-command.cjs');
 fs.copyFileSync(fileURLToPath(new URL('./browser-command.cjs',import.meta.url)),script);
 const command=path.join(dir,process.platform==='win32'?'browser.cmd':'browser');
 if(process.platform==='win32'){
  fs.writeFileSync(command,'@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"'+process.execPath+'" "%~dp0browser-command.cjs" %*\r\n');
 }else{
  fs.writeFileSync(command,'#!/bin/sh\nexport ELECTRON_RUN_AS_NODE=1\nexec '+JSON.stringify(process.execPath)+' '+JSON.stringify(script)+' "$@"\n',{mode:0o700});
 }
 function write(name,content){
  const file=path.join(dir,name);
  fs.writeFileSync(file,JSON.stringify(content),{mode:0o600});
  return file;
 }
 const headers={Authorization:'Bearer '+token};
 const servers={};
 if(url)servers.goodstuff_browser={type:'http',url,headers};
 if(tabGrant){
  env.GOODSTUFF_TABS_TOKEN=tabGrant.token;env.GOODSTUFF_TABS_URL=tabGrant.url;
  servers.goodstuff_tabs={type:'http',url:tabGrant.url,headers:{Authorization:'Bearer '+tabGrant.token}};
 }
 if(kind==='claude'){
  args.push('--mcp-config',write('claude.json',{mcpServers:servers}));
 }else if(kind==='codex'){
  if(url)args.push('-c','mcp_servers.goodstuff_browser.url='+JSON.stringify(url),'-c','mcp_servers.goodstuff_browser.bearer_token_env_var="GOODSTUFF_BROWSER_TOKEN"');
  if(tabGrant)args.push('-c','mcp_servers.goodstuff_tabs.url='+JSON.stringify(tabGrant.url),'-c','mcp_servers.goodstuff_tabs.bearer_token_env_var="GOODSTUFF_TABS_TOKEN"');
 }
 const tabsCommand=path.join(dir,process.platform==='win32'?'tabs.cmd':'tabs');
 const tabsScript=path.join(dir,'tabs-command.cjs');
 fs.copyFileSync(fileURLToPath(new URL('./tabs-command.cjs',import.meta.url)),tabsScript);
 if(process.platform==='win32')fs.writeFileSync(tabsCommand,'@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"'+process.execPath+'" "%~dp0tabs-command.cjs" %*\r\n');
 else fs.writeFileSync(tabsCommand,'#!/bin/sh\nexport ELECTRON_RUN_AS_NODE=1\nexec '+JSON.stringify(process.execPath)+' '+JSON.stringify(tabsScript)+' "$@"\n',{mode:0o700});
 return {args,env,command,tabsCommand,close:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
