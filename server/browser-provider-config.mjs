import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Configuration is scoped to the child process and removed when its turn ends.
export function browserProviderConfig(kind,url,token){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-browser-'));
 const env={GOODSTUFF_BROWSER_TOKEN:token,GOODSTUFF_BROWSER_URL:url};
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
 if(kind==='claude'){
  args.push('--mcp-config',write('claude.json',{mcpServers:{goodstuff_browser:{type:'http',url,headers}}}));
 }else if(kind==='codex'){
  args.push('-c','mcp_servers.goodstuff_browser.url='+JSON.stringify(url),'-c','mcp_servers.goodstuff_browser.bearer_token_env_var="GOODSTUFF_BROWSER_TOKEN"');
 }
 return {args,env,command,close:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
