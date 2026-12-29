const limit=12000;
const printable=value=>typeof value==='string'?value.slice(0,limit):value==null?'':JSON.stringify(value,null,2).slice(0,limit);

// CLI streams mix incremental deltas with complete snapshots of the same item.
export function createAgentStream(output,kind){
 const texts=new Map(),events=new Map(),toolBlocks=new Map(),parts=new Map();
 let messageId='claude-0',geminiId=0,sequence=0,piMessage=0;
 function text(key,value,append=false){
  if(typeof value!=='string')return;
  texts.set(key,append?(texts.get(key)||'')+value:value);
  if(texts.get(key)||parts.has('text:'+key)){
   parts.set('text:'+key,{type:'text',id:key,text:texts.get(key)});
   output.parts=[...parts.values()];
  }
  output.text=[...texts.values()].filter(Boolean).join('\n\n');
 }
 function event(key,type,label,detail='',status='completed',append=false){
  const old=events.get(key);
  const now=Date.now(),startedAt=old?.startedAt??(status==='running'?now:undefined);
  const endedAt=status==='running'?undefined:old?.endedAt??(startedAt!==undefined?now:undefined);
  const next={id:key,type,label:label||old?.label||'Tool',detail:append?((old?.detail||'')+printable(detail)).slice(0,limit):printable(detail)||old?.detail||'',status,
   ...(startedAt!==undefined?{startedAt}:{}),...(endedAt!==undefined?{endedAt}:{})};
  events.set(key,next);
  if(!parts.has('event:'+key))parts.set('event:'+key,{type:'activity',id:key});
  output.parts=[...parts.values()];
  if(events.size>150)events.delete(events.keys().next().value);
  output.events=[...events.values()];
 }
 function claudeBlock(block,index,id,append=false){
  if(!block)return;
  const key=id+':'+index;
  if(block.type==='text')text(key,block.text||'',append);
  if(block.type==='thinking')event(key,'thinking','Thinking',block.thinking||'',append?'running':'completed',append);
  if(block.type==='tool_use'){
   const toolKey='tool:'+block.id;toolBlocks.set(key,toolKey);
   event(toolKey,'tool',block.name||'Tool',block.input&&Object.keys(block.input).length?block.input:'','running');
  }
  if(block.type==='tool_result'){
   const toolKey='tool:'+block.tool_use_id,previous=events.get(toolKey);
   event(toolKey,'tool',previous?.label||'Tool result',(previous?.detail?previous.detail+'\n\nResult\n':'')+printable(block.content),block.is_error?'failed':'completed');
  }
 }
 function consume(e){
  if(!e||typeof e!=='object')return false;
  if(e.type==='subagent'){event('subagent:'+e.id,'subagent',e.label,e.detail,e.status);return true;}
  if(kind==='pi'){
   if(e.type==='message_start'&&e.message?.role==='assistant'){piMessage++;return true;}
   if(e.type==='message_update'){
    const v=e.assistantMessageEvent||{},key='pi:'+piMessage+':'+(v.contentIndex??0);
    if(v.type==='text_delta')text(key,v.delta||'',true);
    else if(v.type==='text_end')text(key,v.content||'');
    else if(v.type==='thinking_delta')event('thinking:'+key,'thinking','Thinking',v.delta||'','running',true);
    else if(v.type==='thinking_end')event('thinking:'+key,'thinking','Thinking',v.content||'','completed');
    return true;
   }
   if(e.type?.startsWith('tool_execution_')){
    const key='tool:'+e.toolCallId,old=events.get(key),label=e.toolName||old?.label||'Tool';
    const input=printable(e.args||{}),result=e.type==='tool_execution_end'?e.result:e.partialResult;
    event(key,'tool',label,[input,result&&'Result\n'+printable(result)].filter(Boolean).join('\n'),e.type==='tool_execution_end'?(e.isError?'failed':'completed'):'running');
    return true;
   }
   return false;
  }
  if(kind==='codex'&&e.item){
   const item=e.item,key='codex:'+String(item.id??item.type),status=e.type==='item.completed'?(item.status==='failed'||item.exit_code&&item.exit_code!==0?'failed':'completed'):'running';
   if(item.type==='agent_message')text(key,item.text||'');
   else if(item.type==='reasoning')event(key,'thinking','Thinking',item.text||item.summary||'',status);
   else if(['command_execution','file_change','mcp_tool_call','web_search','todo_list','collab_tool_call'].includes(item.type)){
    const label=({command_execution:'Command',file_change:'File changes',mcp_tool_call:item.tool||'MCP tool',web_search:'Web search',todo_list:'Task list',collab_tool_call:'Agent tool'})[item.type];
    const detail=[item.command,item.query,item.arguments&&printable(item.arguments),item.changes&&printable(item.changes),item.items&&printable(item.items),item.aggregated_output].filter(Boolean).join('\n');
    event(key,'tool',label,detail,status);
   }
   return true;
  }
  if(kind==='claude'){
   if(e.type==='stream_event'){
    const v=e.event||{},index=v.index??0,key=messageId+':'+index;
    if(v.type==='message_start'){messageId=v.message?.id||'claude-'+(++sequence);return true;}
    if(v.type==='content_block_start'){claudeBlock(v.content_block,index,messageId);return true;}
    if(v.type==='content_block_delta'){
     const d=v.delta||{};
     if(d.type==='text_delta')text(key,d.text||'',true);
     else if(d.type==='thinking_delta')event(key,'thinking','Thinking',d.thinking||'','running',true);
     else if(d.type==='input_json_delta'){
      const toolKey=toolBlocks.get(key);
      if(toolKey)event(toolKey,'tool',events.get(toolKey).label,d.partial_json||'','running',true);
     }
     return true;
    }
    if(v.type==='content_block_stop'&&events.get(key)?.type==='thinking')event(key,'thinking','Thinking','','completed');
    return true;
   }
   if(e.type==='assistant'&&Array.isArray(e.message?.content)){
    const id=e.message.id||messageId;e.message.content.forEach((block,index)=>claudeBlock(block,index,id));return true;
   }
   if(e.type==='user'&&Array.isArray(e.message?.content)){e.message.content.forEach((block,index)=>{if(block.type==='tool_result')claudeBlock(block,index,messageId);});return true;}
  }
  if(kind==='gemini'){
   if(e.type==='message'&&e.role==='assistant'){text('gemini:'+geminiId,e.content||'',e.delta===true);return true;}
   if(e.type==='tool_use'){event('tool:'+String(e.tool_id||++sequence),'tool',e.tool_name,e.parameters,'running');return true;}
   if(e.type==='tool_result'){const key='tool:'+String(e.tool_id||'unknown'),previous=events.get(key);event(key,'tool',previous?.label||'Tool result',(previous?.detail?previous.detail+'\n\nResult\n':'')+printable(e.output||e.error),e.status==='error'?'failed':'completed');geminiId++;return true;}
   if(e.type==='thought'){event('gemini-thought:'+String(++sequence),'thinking','Thinking',e.description||e.subject||e.text);return true;}
  }
  if(kind==='opencode'){
   // OpenCode v2 sends live session events over SSE.
   const d=e.data||{},partKey='opencode:'+String(d.assistantMessageID||'')+':'+String(d.ordinal??0);
   if(e.type==='permission.asked'){
    const key='permission:'+d.id;
    event(key,'tool','Permission required',[d.action,...(d.resources||[])].join('\n'),'running');
    events.set(key,{...events.get(key),permissionId:d.id});output.events=[...events.values()];return true;
   }
   if(e.type==='permission.replied'){
    const key='permission:'+d.requestID;
    if(events.has(key)){const old=events.get(key);event(key,'tool','Permission '+(d.reply==='reject'?'denied':'allowed'),old.detail,d.reply==='reject'?'failed':'completed');}
    return true;
   }
   if(e.type==='session.text.started'){return true;}
   if(e.type==='session.text.delta'){text(partKey,d.delta||'',true);return true;}
   if(e.type==='session.text.ended'){text(partKey,d.text||'');return true;}
   if(e.type==='session.reasoning.delta'){event('reason:'+partKey,'thinking','Thinking',d.delta||'','running',true);return true;}
   if(e.type==='session.reasoning.ended'){event('reason:'+partKey,'thinking','Thinking',d.text||'','completed');return true;}
   if(e.type?.startsWith('session.tool.')){
    const key='tool:'+String(d.id||'unknown'),old=events.get(key);
    if(e.type==='session.tool.input.started')event(key,'tool',d.name||'Tool','','running');
    else if(e.type==='session.tool.input.delta')event(key,'tool',old?.label,d.delta||'','running',true);
    else if(e.type==='session.tool.called')event(key,'tool',d.name||old?.label,d.input||'','running');
    else if(e.type==='session.tool.progress')event(key,'tool',old?.label,d.content||d.progress||d.metadata||'','running');
    else if(e.type==='session.tool.success'||e.type==='session.tool.failed')event(key,'tool',old?.label,[old?.detail,d.content&&printable(d.content),d.error&&printable(d.error)].filter(Boolean).join('\n'),e.type.endsWith('failed')?'failed':'completed');
    return true;
   }
   const part=e.part||{};
   if(e.type==='text'){text('opencode:'+String(part.id||'text'),part.text||'');return true;}
   if(e.type==='reasoning'){event('opencode:'+String(part.id||'reasoning'),'thinking','Thinking',part.text,'running');return true;}
   if(e.type==='tool_use'){const state=part.state||{};event('opencode:'+String(part.callID||part.id||++sequence),'tool',part.tool||'Tool',[state.input&&printable(state.input),state.output].filter(Boolean).join('\n'),state.status==='error'?'failed':state.status==='completed'?'completed':'running');return true;}
  }
  if(e.type==='error'){text('error:'+ ++sequence,typeof e.message==='string'?e.message:printable(e.error||e.message||'Agent error'));return true;}
  return false;
 }
 function finish(failed=false){
  if(!output.events)return;
  output.events=output.events.map(item=>{if(item.status!=='running')return item;const {permissionId,...rest}=item;return {...rest,status:failed?'failed':'completed',endedAt:Date.now()};});
 }
 return {consume,finish,plain:raw=>text('plain:'+ ++sequence,raw+'\n')};
}
