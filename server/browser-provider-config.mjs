import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Configuration is scoped to the child process and removed when its turn ends.
export function browserProviderConfig(kind,url,token,tabGrant,subagentGrant){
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
 if(subagentGrant){
  env.GOODSTUFF_SUBAGENT_TOKEN=subagentGrant.token;
  servers.goodstuff_subagents={type:'http',url:subagentGrant.url,headers:{Authorization:'Bearer '+subagentGrant.token}};
  if(kind==='gemini'){
   let system={};
   const existing=process.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH||(process.platform==='win32'
    ?path.join(process.env.ProgramData||'C:\\ProgramData','gemini-cli','settings.json')
    :process.platform==='darwin'?'/Library/Application Support/GeminiCli/settings.json':'/etc/gemini-cli/settings.json');
   try{system=JSON.parse(fs.readFileSync(existing,'utf8'));}catch{}
   env.GEMINI_CLI_SYSTEM_SETTINGS_PATH=write('gemini-system.json',{...system,experimental:{...system.experimental,enableAgents:false},mcpServers:{...system.mcpServers,
    goodstuff_subagents:{httpUrl:subagentGrant.url,headers:{Authorization:'Bearer '+subagentGrant.token},trust:true,includeTools:['delegate_research']}}});
  }
  if(kind==='opencode'){
   let config={};try{config=JSON.parse(process.env.OPENCODE_CONFIG_CONTENT||'{}');}catch{}
   env.OPENCODE_CONFIG_CONTENT=JSON.stringify({...config,permission:{...config.permission,task:'deny'},mcp:{...config.mcp,goodstuff_subagents:{type:'remote',url:subagentGrant.url,headers:{Authorization:'Bearer '+subagentGrant.token},enabled:true}}});
  }
 }
 if(kind==='claude'){
  args.push('--mcp-config',write('claude.json',{mcpServers:servers}));
  if(subagentGrant)args.push('--allowedTools','mcp__goodstuff_subagents__delegate_research','--disallowedTools','Agent,Task');
 }else if(kind==='codex'){
  if(url)args.push('-c','mcp_servers.goodstuff_browser.url='+JSON.stringify(url),'-c','mcp_servers.goodstuff_browser.bearer_token_env_var="GOODSTUFF_BROWSER_TOKEN"');
  if(tabGrant)args.push('-c','mcp_servers.goodstuff_tabs.url='+JSON.stringify(tabGrant.url),'-c','mcp_servers.goodstuff_tabs.bearer_token_env_var="GOODSTUFF_TABS_TOKEN"');
  if(subagentGrant)args.push('-c','features.multi_agent=false','-c','mcp_servers.goodstuff_subagents.url='+JSON.stringify(subagentGrant.url),'-c','mcp_servers.goodstuff_subagents.bearer_token_env_var="GOODSTUFF_SUBAGENT_TOKEN"');
 }
 const tabsCommand=path.join(dir,process.platform==='win32'?'tabs.cmd':'tabs');
 const tabsScript=path.join(dir,'tabs-command.cjs');
 fs.copyFileSync(fileURLToPath(new URL('./tabs-command.cjs',import.meta.url)),tabsScript);
 if(process.platform==='win32')fs.writeFileSync(tabsCommand,'@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"'+process.execPath+'" "%~dp0tabs-command.cjs" %*\r\n');
 else fs.writeFileSync(tabsCommand,'#!/bin/sh\nexport ELECTRON_RUN_AS_NODE=1\nexec '+JSON.stringify(process.execPath)+' '+JSON.stringify(tabsScript)+' "$@"\n',{mode:0o700});
 return {args,env,command,tabsCommand,close:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
