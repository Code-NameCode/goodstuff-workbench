// Minimal stdio MCP server for local Workbench tools. Configure in your agent's MCP settings.
import readline from 'node:readline';
const base=process.env.WORKBENCH_API_URL||'http://127.0.0.1:4317';
const tools=[
 {name:'browser_tabs',description:'List open Workbench desktop browser tabs.',inputSchema:{type:'object',properties:{}}},
 {name:'browser_navigate',description:'Navigate an existing Workbench browser tab to a URL.',inputSchema:{type:'object',properties:{id:{type:'string'},url:{type:'string'}},required:['id','url']}},
 {name:'browser_inspect',description:'Read visible text and links from a Workbench browser tab.',inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id']}},
 {name:'browser_click',description:'Click an element in a desktop browser tab. This may submit or change data.',inputSchema:{type:'object',properties:{id:{type:'string'},selector:{type:'string'}},required:['id','selector']}},
 {name:'browser_fill',description:'Fill a text field in a desktop browser tab.',inputSchema:{type:'object',properties:{id:{type:'string'},selector:{type:'string'},value:{type:'string'}},required:['id','selector','value']}},
 {name:'workspace_references',description:'List saved context references in a specified Workbench project.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId']}},
 {name:'workspace_artifacts',description:'List PDF, notebook and other artifacts in a Workbench project.',inputSchema:{type:'object',properties:{projectId:{type:'string'}},required:['projectId']}},
 {name:'workspace_pdf_page',description:'Read text from a specific page of a project PDF.',inputSchema:{type:'object',properties:{projectId:{type:'string'},path:{type:'string'},page:{type:'number'}},required:['projectId','path','page']}},
 ...['gmail','onedrive','canva','gdrive','gcalendar'].map(id=>({name:'read_'+id,description:'Read the connected '+id+' account listing.',inputSchema:{type:'object',properties:{}}})),
 {name:'search_connected_service',description:'Search a connected read-only account.',inputSchema:{type:'object',properties:{id:{type:'string',enum:['gmail','onedrive','canva','gdrive','gcalendar']},query:{type:'string'},cursor:{type:'string'}},required:['id']}},
 {name:'read_connected_item',description:'Read an item returned by a connected account search.',inputSchema:{type:'object',properties:{id:{type:'string',enum:['gmail','onedrive','canva','gdrive','gcalendar']},itemId:{type:'string'}},required:['id','itemId']}}
];
async function call(name,args){
 let route,body,method='POST';
 if(name==='browser_tabs'){route='browser';body={action:'list'};}
 else if(name==='browser_navigate'){route='browser';body={action:'navigate',id:args.id,url:args.url};}
 else if(name==='browser_inspect'){route='browser';body={action:'inspect',id:args.id};}
 else if(name==='browser_click'||name==='browser_fill'){route='browser';body={action:name.slice(8),id:args.id,selector:args.selector,value:args.value};}
 else if(['read_gmail','read_onedrive','read_canva','read_gdrive','read_gcalendar'].includes(name)){route='connections/read';body={id:name.slice(5)};}
 else if(name==='search_connected_service'){route='connections/browse';body={id:args.id,query:args.query,cursor:args.cursor};}
 else if(name==='read_connected_item'){route='connections/item';body={id:args.id,itemId:args.itemId};}
 else if(name==='workspace_references'||name==='workspace_artifacts'){method='GET';route=(name==='workspace_references'?'references':'artifacts')+'?project='+encodeURIComponent(args.projectId);}
 else if(name==='workspace_pdf_page'){method='GET';route='pdf/text?project='+encodeURIComponent(args.projectId)+'&path='+encodeURIComponent(args.path)+'&page='+encodeURIComponent(args.page);}
 else throw Error('Unknown tool');
 const r=await fetch(base+'/api/'+route,{method,headers:{'Content-Type':'application/json',...(process.env.WORKBENCH_TOKEN?{Authorization:'Bearer '+process.env.WORKBENCH_TOKEN}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 const result=await r.json();if(!r.ok)throw Error(result.error||'Request failed');return result;
}
const rl=readline.createInterface({input:process.stdin});
function respond(id,result){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\n');}
rl.on('line',async line=>{
 let m;try{m=JSON.parse(line);}catch{return;}
 if(m.id===undefined)return;
 try{
  if(m.method==='initialize')respond(m.id,{protocolVersion:m.params?.protocolVersion||'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'workbench',version:'0.2.0'}});
  else if(m.method==='ping')respond(m.id,{});
  else if(m.method==='tools/list')respond(m.id,{tools});
  else if(m.method==='tools/call'){try{const result=await call(m.params.name,m.params.arguments||{});respond(m.id,{content:[{type:'text',text:JSON.stringify(result)}]});}catch(e){respond(m.id,{isError:true,content:[{type:'text',text:e.message}]});}}
  else process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'Method not found'}})+'\n');
 }catch(e){process.stderr.write(e.message+'\n');}
});
