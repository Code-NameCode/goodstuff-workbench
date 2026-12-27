// Read server-sent events across arbitrary network chunk boundaries.
export async function readChatStream(response,anthropic,onUpdate=()=>{}){
 const reader=response.body.getReader(),decoder=new TextDecoder();
 const events=new Map();let content='',buffer='',data=[];
 function activity(id,type,label,detail,status='running',append=false){
  const old=events.get(id);
  events.set(id,{id,type,label,detail:append?(old?.detail||'')+detail:detail||old?.detail||'',status});
 }
 function publish(){onUpdate({content,events:[...events.values()]});}
 function consume(raw){
  if(raw==='[DONE]')return;
  let e;try{e=JSON.parse(raw);}catch{return;}
  if(e.error||e.type==='error')throw Error(e.error?.message||'The provider reported a streaming error.');
  if(anthropic){
   const block=e.content_block||{},d=e.delta||{},id='block:'+e.index;
   if(e.type==='content_block_start'){
    if(block.type==='tool_use')activity(id,'tool',block.name||'Tool',block.input&&Object.keys(block.input).length?JSON.stringify(block.input,null,2):'');
    if(block.type==='thinking')activity(id,'thinking','Thinking',block.thinking||'');
   }else if(e.type==='content_block_delta'){
    if(d.type==='text_delta')content+=d.text||'';
    if(d.type==='thinking_delta')activity(id,'thinking','Thinking',d.thinking||'','running',true);
    if(d.type==='input_json_delta')activity(id,'tool',events.get(id)?.label||'Tool',d.partial_json||'','running',true);
   }else if(e.type==='content_block_stop'&&events.has(id)){const old=events.get(id);activity(id,old.type,old.label,'','completed');}
  }else{
   const d=e.choices?.[0]?.delta||{};
   if(typeof d.content==='string')content+=d.content;
   const thinking=d.reasoning_content??d.reasoning;
   if(typeof thinking==='string')activity('thinking','thinking','Thinking',thinking,'running',true);
   for(const call of d.tool_calls||[]){const id='tool:'+call.index,old=events.get(id);activity(id,'tool',call.function?.name||old?.label||'Tool',call.function?.arguments||'','running',true);}
   if(e.choices?.[0]?.finish_reason)for(const [id,old] of events)activity(id,old.type,old.label,'','completed');
  }
  publish();
 }
 function line(value){
  if(value===''){if(data.length){consume(data.join('\n'));data=[];}return;}
  if(value.startsWith('data:'))data.push(value.slice(5).replace(/^ /,''));
 }
 try{
  while(true){const {value,done}=await reader.read();buffer+=decoder.decode(value||new Uint8Array(),{stream:!done});
   let i;while((i=buffer.indexOf('\n'))>=0){line(buffer.slice(0,i).replace(/\r$/,''));buffer=buffer.slice(i+1);}
   if(done)break;
  }
  if(buffer)line(buffer.replace(/\r$/,''));line('');
  for(const [id,old] of events)activity(id,old.type,old.label,'','completed');
  publish();return content;
 }finally{reader.releaseLock();}
}
