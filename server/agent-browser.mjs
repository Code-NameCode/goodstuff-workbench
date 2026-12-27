import {randomBytes,randomUUID} from 'node:crypto';

const string={type:'string'};
const definitions=[
 ['navigate','Open an HTTP or HTTPS URL in the in-app browser.',{url:string},['url']],
 ['inspect','Read the current page text and links.',{},[]],
 ['screenshot','Capture the current in-app browser page as a PNG.',{},[]],
 ['click','Click an element identified by a CSS selector. Only use when requested.',{selector:string},['selector']],
 ['fill','Fill a text field identified by a CSS selector. Only use when requested.',{selector:string,value:string},['selector','value']]
];
export function createAgentBrowser(browser,broadcast){
 const grants=new Map();
 function grant({sessionId,projectId,plan,tabId}){
  const token=randomBytes(32).toString('base64url');
  grants.set(token,{id:tabId||randomUUID(),sessionId,projectId:projectId??null,plan});
  return {token,close:()=>grants.delete(token)};
 }
 async function handle(token,message){
  const g=grants.get(token);
  if(!g)throw Error('Browser access has expired.');
  const {id,method,params={}}=message||{};
  if(id===undefined)return null;
  const reply=result=>({jsonrpc:'2.0',id,result});
  if(method==='initialize')return reply({protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'goodstuff-browser',version:'1.0.0'}});
  if(method==='ping')return reply({});
  if(method==='tools/list')return reply({tools:definitions.filter(([name])=>!g.plan||!['click','fill'].includes(name)).map(([name,description,properties,required])=>({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false}}))});
  if(method!=='tools/call')return {jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}};
  try{
   const name=params.name,args=params.arguments||{};
   if(!definitions.some(([n])=>n===name)||g.plan&&['click','fill'].includes(name))throw Error('Browser action is unavailable.');
   let result;
   if(name==='navigate'){
    const url=new URL(args.url);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Enter an HTTP or HTTPS URL without credentials.');
    result=await browser.navigate(g.id,url.href);
    broadcast('browser.agent',{id:g.id,type:'browser',title:'Agent browser',url:result.url,projectId:g.projectId,sessionId:g.sessionId,agentOwned:true});
   }else if(name==='inspect')result=await browser.inspect(g.id);
   else if(name==='screenshot'){
    const data=await browser.captureTab(g.id);
    return reply({content:[{type:'image',mimeType:'image/png',data}]});
   }else result=await browser.interact(g.id,name,args.selector,args.value);
   return reply({content:[{type:'text',text:JSON.stringify(result??{ok:true})}]});
  }catch(error){return reply({isError:true,content:[{type:'text',text:error.message}]});}
 }
 return {grant,handle,has:token=>grants.has(token)};
}
