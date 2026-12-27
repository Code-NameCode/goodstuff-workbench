import test from 'node:test';
import assert from 'node:assert/strict';
import {createAgentStream} from '../server/agent-stream.mjs';

test('Codex snapshots replace earlier text and retain tool and thinking status',()=>{
 const output={text:''},stream=createAgentStream(output,'codex');
 const item=(type,id,extra={},phase='updated')=>stream.consume({type:'item.'+phase,item:{type,id,...extra}});
 item('reasoning','r',{text:'Checking'});
 item('command_execution','c',{command:'npm test'},'started');
 item('command_execution','c',{command:'npm test',aggregated_output:'passed',exit_code:0},'completed');
 item('agent_message','m',{text:'Hel'});item('agent_message','m',{text:'Hello'},'completed');
 stream.finish();
 assert.equal(output.text,'Hello');assert.equal(output.events.length,2);
 assert.equal(output.events[0].type,'thinking');assert.equal(output.events[1].status,'completed');
 assert.match(output.events[1].detail,/npm test[\s\S]*passed/);
});

test('Claude deltas reconcile with final messages and tool results',()=>{
 const output={text:''},stream=createAgentStream(output,'claude');
 const partial=event=>stream.consume({type:'stream_event',event});
 partial({type:'message_start',message:{id:'m'}});
 partial({type:'content_block_start',index:0,content_block:{type:'thinking',thinking:''}});
 partial({type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'Inspecting'}});
 partial({type:'content_block_stop',index:0});
 partial({type:'content_block_start',index:1,content_block:{type:'tool_use',id:'t',name:'Read',input:{}}});
 partial({type:'content_block_delta',index:1,delta:{type:'input_json_delta',partial_json:'{"file":"a"}'}});
 partial({type:'content_block_start',index:2,content_block:{type:'text',text:''}});
 partial({type:'content_block_delta',index:2,delta:{type:'text_delta',text:'Hello '}});
 partial({type:'content_block_delta',index:2,delta:{type:'text_delta',text:'world'}});
 stream.consume({type:'assistant',message:{id:'m',content:[{type:'thinking',thinking:'Inspecting'},{type:'tool_use',id:'t',name:'Read',input:{file:'a'}},{type:'text',text:'Hello world'}]}});
 stream.consume({type:'user',message:{content:[{type:'tool_result',tool_use_id:'t',content:'file contents'}]}});
 assert.equal(output.text,'Hello world');assert.equal(output.events.length,2);
 assert.equal(output.events[1].status,'completed');assert.match(output.events[1].detail,/file contents/);assert.match(output.events[1].detail,/"file"/);
});

test('Gemini deltas and OpenCode tool events are normalized',()=>{
 const gem={text:''},g=createAgentStream(gem,'gemini');
 g.consume({type:'message',role:'assistant',content:'Hi ',delta:true});g.consume({type:'message',role:'assistant',content:'there',delta:true});
 g.consume({type:'tool_use',tool_id:'1',tool_name:'read_file',parameters:{path:'a'}});g.consume({type:'tool_result',tool_id:'1',output:'ok'});
 assert.equal(gem.text,'Hi there');assert.equal(gem.events[0].status,'completed');
 const out={text:''},o=createAgentStream(out,'opencode');
 o.consume({type:'text',part:{id:'p',text:'A'}});o.consume({type:'text',part:{id:'p',text:'AB'}});
 o.consume({type:'tool_use',part:{id:'p2',tool:'read',state:{status:'completed',output:'ok'}}});
 assert.equal(out.text,'AB');assert.equal(out.events[0].label,'read');
});
