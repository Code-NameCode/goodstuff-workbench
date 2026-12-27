import {randomBytes} from 'node:crypto';

const str={type:'string'},obj={type:'object'},rev={type:'integer',minimum:1};
const schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
export const customTabTools=[
 {name:'create_tab',description:'Create a persistent tab in the current project. Optional config for todo is {items:[{id,text,priority:low|medium|high,status:todo|in-progress|done}]}. Whiteboard config is {nodes:[{id,type:text|sticky|shape,text,x,y}],edges:[{id,from,to}]}. Omit config for an empty tab.',inputSchema:schema({name:str,type:{enum:['whiteboard','todo'],type:'string'},config:obj},['name','type'])},
 {name:'list_tabs',description:'List custom tabs in the current project.',inputSchema:schema({})},
 {name:'read_tab',description:'Read the latest state and revision of a custom tab.',inputSchema:schema({tab_id:str},['tab_id'])},
 {name:'update_tab',description:'Update a tab using its current revision. Payload accepts name, state or operations. Operations are [{collection:items|nodes|edges,action:upsert,item:{id,...fields}}] or [{collection,action:remove,id}]. Upsert merges fields for existing items.',inputSchema:schema({tab_id:str,revision:rev,payload:obj},['tab_id','revision','payload'])},
 {name:'delete_tab',description:'Delete a custom tab when requested by the user.',inputSchema:schema({tab_id:str,revision:rev},['tab_id','revision'])}
];
export function callCustomTabTool(service,projectId,name,args={},readOnly=false){
 if(!customTabTools.some(t=>t.name===name))throw Error('Unknown tab tool.');
 if(readOnly&&['create_tab','update_tab','delete_tab'].includes(name))throw Error('Tab writes are unavailable in plan mode.');
 if(name==='create_tab')return service.create(projectId,args);
 if(name==='list_tabs')return service.list(projectId);
 if(name==='read_tab')return service.read(projectId,args.tab_id);
 if(name==='update_tab')return service.update(projectId,args.tab_id,args);
 return service.remove(projectId,args.tab_id,args.revision);
}
export function createTabToolTransport(service){
 const grants=new Map();
 function grant(projectId,readOnly){const token=randomBytes(32).toString('base64url');grants.set(token,{projectId,readOnly});return {token,close:()=>grants.delete(token)};}
 function handle(token,message){
  const scope=grants.get(token);if(!scope)throw Error('Tab access has expired.');
  const {id,method,params={}}=message||{};
  if(id===undefined)return null;
  const reply=result=>({jsonrpc:'2.0',id,result});
  if(method==='initialize')return reply({protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'goodstuff-tabs',version:'1.0.0'}});
  if(method==='ping')return reply({});
  if(method==='tools/list')return reply({tools:customTabTools.filter(t=>!scope.readOnly||['list_tabs','read_tab'].includes(t.name))});
  if(method!=='tools/call')return {jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}};
  try{return reply({content:[{type:'text',text:JSON.stringify(callCustomTabTool(service,scope.projectId,params.name,params.arguments,scope.readOnly))}]});}
  catch(error){return reply({isError:true,content:[{type:'text',text:error.message}]});}
 }
 return {grant,handle,has:token=>grants.has(token)};
}
export function piCustomTabTools(Type,service,projectId,readOnly){
 return customTabTools.filter(t=>!readOnly||['list_tabs','read_tab'].includes(t.name)).map(t=>({
  name:t.name,label:t.name,description:t.description,parameters:Type.Unsafe(t.inputSchema),
  execute:async(_id,args)=>({content:[{type:'text',text:JSON.stringify(callCustomTabTool(service,projectId,t.name,args,readOnly))}],details:{}})
 }));
}
