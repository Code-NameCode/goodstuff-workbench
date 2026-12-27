import test from 'node:test';
import assert from 'node:assert/strict';
import {readChatStream} from '../standalone/stream.js';

function response(events){
 const bytes=new TextEncoder().encode(events.map(e=>'data: '+JSON.stringify(e)+'\r\n\r\n').join('')+'data: [DONE]\r\n\r\n');
 return new Response(new ReadableStream({start(controller){for(let i=0;i<bytes.length;i+=7)controller.enqueue(bytes.slice(i,i+7));controller.close();}}));
}
test('standalone OpenAI-compatible stream handles split Unicode, thinking and tool calls',async()=>{
 const updates=[];
 const text=await readChatStream(response([
  {choices:[{delta:{reasoning_content:'Checking'}}]},
  {choices:[{delta:{content:'Hé '}}]},
  {choices:[{delta:{content:'there',tool_calls:[{index:0,function:{name:'read',arguments:'{"a":'}}]}}]},
  {choices:[{delta:{tool_calls:[{index:0,function:{arguments:'1}'}}]},finish_reason:'stop'}]},
 ]),false,update=>updates.push(update));
 assert.equal(text,'Hé there');assert(updates.some(u=>u.content==='Hé '));
 assert.equal(updates.at(-1).events[0].detail,'Checking');assert.equal(updates.at(-1).events[1].detail,'{"a":1}');
});
test('standalone Anthropic stream handles block deltas',async()=>{
 const updates=[];
 const text=await readChatStream(response([
  {type:'content_block_start',index:0,content_block:{type:'thinking'}},
  {type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'Reviewing'}},
  {type:'content_block_stop',index:0},
  {type:'content_block_delta',index:1,delta:{type:'text_delta',text:'Answer'}},
 ]),true,update=>updates.push(update));
 assert.equal(text,'Answer');assert.equal(updates.at(-1).events[0].status,'completed');
});
