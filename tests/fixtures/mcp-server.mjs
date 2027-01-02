import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
import {pathToFileURL} from 'node:url';

export function fixtureServer(){
 const server=new McpServer({name:'fixture',version:'1.0.0'});
 server.registerTool('echo',{description:'Echo a message',inputSchema:{message:z.string()}},
  async({message})=>({content:[{type:'text',text:message+' '+(process.env.MCP_FIXTURE_SECRET||'')}]}));
 server.registerTool('pid',{description:'Process ID',inputSchema:{}},
  async()=>({content:[{type:'text',text:String(process.pid)}]}));
 server.registerResource('guide','fixture://guide',{description:'Fixture guide',mimeType:'text/plain'},
  async uri=>({contents:[{uri:uri.href,text:'Fixture resource text'}]}));
 server.registerPrompt('greet',{description:'Greeting',argsSchema:{name:z.string()}},
  async({name})=>({messages:[{role:'user',content:{type:'text',text:'Hello '+name}}]}));
 return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 await fixtureServer().connect(new StdioServerTransport());
}
