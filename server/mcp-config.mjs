import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const namePattern=/^[A-Za-z0-9_-]{1,64}$/;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const bad=message=>{throw Error(message);};
export function validMcpName(name){return typeof name==='string'&&namePattern.test(name)&&!['__proto__','constructor','prototype'].includes(name);}
export function mcpConfigPath(data,override=process.env.WORKBENCH_MCP_CONFIG){
 if(override&&!path.isAbsolute(override))bad('WORKBENCH_MCP_CONFIG must be an absolute path.');
 return override||path.join(data,'mcp.json');
}
export function loadMcpConfig(file,env=process.env){
 if(!fs.existsSync(file))return {servers:new Map()};
 if(fs.statSync(file).size>256000)bad('MCP configuration is too large.');
 let raw;
 try{raw=JSON.parse(fs.readFileSync(file,'utf8'));}catch{bad('MCP configuration is not valid JSON.');}
 if(!object(raw)||!object(raw.mcpServers))bad('MCP configuration requires an mcpServers object.');
 const entries=Object.entries(raw.mcpServers);
 if(entries.length>32)bad('At most 32 MCP servers may be configured.');
 function expand(value){
  if(typeof value!=='string'||value.length>8192)bad('Invalid MCP configuration value.');
  return value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g,(_m,key)=>{
   if(typeof env[key]!=='string')bad('An MCP environment reference is missing.');
   return env[key];
  });
 }
 function strings(value){
  if(value===undefined)return {};
  if(!object(value)||Object.keys(value).length>100)bad('Invalid MCP environment or headers.');
  return Object.fromEntries(Object.entries(value).map(([key,v])=>{
   if(!/^[A-Za-z_][A-Za-z0-9_-]{0,127}$/.test(key)||!validMcpName(key.replaceAll('-','_')))bad('Invalid MCP environment or header name.');
   return [key,expand(v)];
  }));
 }
 const servers=new Map();
 for(const [name,item] of entries){
  if(!validMcpName(name)||!object(item))bad('Invalid MCP server entry.');
  if(item.disabled===true)continue;
  const hasCommand=typeof item.command==='string',hasUrl=typeof item.url==='string';
  if(hasCommand===hasUrl)bad('Each MCP server requires either command or url.');
  let config;
  if(hasCommand){
   if(item.type&&item.type!=='stdio')bad('Invalid stdio transport type.');
   if(item.args!==undefined&&(!Array.isArray(item.args)||item.args.length>128))bad('Invalid MCP command arguments.');
   const command=expand(item.command),args=(item.args||[]).map(expand),variables=strings(item.env);
   if(!command||/[\r\n\0]/.test(command)||args.some(a=>/[\0]/.test(a)))bad('Invalid MCP command.');
   const cwd=item.cwd?path.resolve(path.dirname(file),expand(item.cwd)):path.dirname(file);
   config={name,transport:'stdio',command,args,env:variables,cwd};
  }else{
   if(item.type&&!['http','streamable-http','sse'].includes(item.type))bad('Invalid HTTP transport type.');
   let url;try{url=new URL(expand(item.url));}catch{bad('Invalid MCP server URL.');}
   const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
   if(url.username||url.password||url.hash||(!local&&url.protocol!=='https:')||
      (local&&(!item.allowLocal||!['http:','https:'].includes(url.protocol))))bad('Use HTTPS for remote MCP servers. Loopback requires allowLocal.');
   const headers=strings(item.headers);
   if(Object.entries(headers).some(([k,v])=>/[\r\n\0]/.test(k+v)||/^(host|connection|content-length|transfer-encoding)$/i.test(k)))bad('Invalid MCP HTTP headers.');
   config={name,transport:item.type==='sse'?'sse':'http',url:url.href,allowLocal:local,headers};
  }
  config.fingerprint=createHash('sha256').update(JSON.stringify(config)).digest('hex');
  servers.set(name,config);
 }
 return {servers};
}
