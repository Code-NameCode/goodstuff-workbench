// Translate Codex app-server notifications to the same events used by exec --json.
export function createCodexRpc({child,session,project,context,getContext=()=>context,plan,model,effort,emit,fail}){
 let next=0,threadId=null,finished=false,started=false;
 const pending=new Map(),items=new Map();
 function send(value){if(!child.stdin.destroyed)child.stdin.write(JSON.stringify(value)+'\n');}
 function request(method,params,callback){const id=++next;pending.set(id,callback);send({id,method,params});}
 function abort(message){if(finished)return;finished=true;fail(message);child.stdin.end();}
 function itemEvent(item,phase){
  if(!item?.id)return;
  const type=({agentMessage:'agent_message',reasoning:'reasoning',commandExecution:'command_execution',fileChange:'file_change',mcpToolCall:'mcp_tool_call',webSearch:'web_search',collabAgentToolCall:'collab_tool_call'})[item.type];
  if(!type)return;
  const converted={...item,type,aggregated_output:item.aggregatedOutput,exit_code:item.exitCode};
  if(type==='reasoning')converted.text=(item.summary||[]).join('\n')||items.get(item.id)?.text||'';
  items.set(item.id,converted);emit({type:'item.'+phase,item:converted});
 }
 function handle(e){
  if(e.id!==undefined&&!e.method){
   const callback=pending.get(e.id);pending.delete(e.id);
   if(callback){if(e.error)abort(e.error.message||'Codex app-server request failed');else callback(e.result||{});}
   return true;
  }
  if(e.method&&e.id!==undefined){
   // Non-interactive runs must never implicitly approve a requested action.
   if(/requestApproval$/.test(e.method))send({id:e.id,result:{decision:'decline'}});
   else send({id:e.id,error:{code:-32601,message:'This request is not supported by Workbench.'}});
   return true;
  }
  const p=e.params||{};
  if(e.method==='item/started'||e.method==='item/completed'){itemEvent(p.item,e.method==='item/started'?'started':'completed');return true;}
  if(e.method==='item/agentMessage/delta'){
   const old=items.get(p.itemId)||{id:p.itemId,type:'agent_message',text:''};old.text=(old.text||'')+(p.delta||'');items.set(p.itemId,old);emit({type:'item.updated',item:old});return true;
  }
  if(e.method==='item/reasoning/summaryTextDelta'){
   const old=items.get(p.itemId)||{id:p.itemId,type:'reasoning',text:''};old.text=(old.text||'')+(p.delta||'');items.set(p.itemId,old);emit({type:'item.updated',item:old});return true;
  }
  if(e.method==='item/commandExecution/outputDelta'){
   const old=items.get(p.itemId)||{id:p.itemId,type:'command_execution'};old.aggregated_output=(old.aggregated_output||'')+(p.delta||'');items.set(p.itemId,old);emit({type:'item.updated',item:old});return true;
  }
  if(e.method==='turn/completed'){
   if(p.turn?.status==='failed')fail(p.turn.error?.message||'Codex turn failed');
   finished=true;child.stdin.end();return true;
  }
  if(e.method==='error'&&!p.willRetry)fail(p.error?.message||'Codex reported an error');
  return true;
 }
 function start(){
  request('initialize',{clientInfo:{name:'goodstuff_work',title:'Goodstuff-Work',version:'0.4.0'},capabilities:null},()=>{
   send({method:'initialized'});
   const params={cwd:project.path,approvalPolicy:'never',...(plan?{sandbox:'read-only'}:{}),...(model?{model}:{}),...(effort?{config:{model_reasoning_effort:effort}}:{})};
   request(session.remoteId?'thread/resume':'thread/start',session.remoteId?{...params,threadId:session.remoteId}:params,result=>{
    threadId=result.thread?.id;if(!threadId){abort('Codex did not return a thread ID.');return;}
    session.remoteId=threadId;started=true;
    request('turn/start',{threadId,input:[{type:'text',text:getContext(),text_elements:[]}],summary:'auto',...(effort?{effort}:{}),...(model?{model}:{})},()=>{});
   });
  });
 }
 return {start,handle,get finished(){return finished;},get started(){return started;}};
}
