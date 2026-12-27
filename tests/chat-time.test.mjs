import test from 'node:test';
import assert from 'node:assert/strict';
import {thoughtDuration,durationLabel,messageTime} from '../server/chat-time.mjs';
import {createAgentStream} from '../server/agent-stream.mjs';

test('thought timing combines overlapping intervals and ignores tools',()=>{
 const events=[{type:'thinking',startedAt:1000,endedAt:4000},{type:'thinking',startedAt:3000,endedAt:6000},
  {type:'tool',startedAt:6000,endedAt:9000},{type:'thinking',startedAt:10000,status:'running'}];
 assert.equal(thoughtDuration(events,11000),6);
 assert.equal(durationLabel(65),'1m 5s');
 assert.equal(thoughtDuration([{type:'thinking',status:'completed'}]),null);
 assert.equal(messageTime('invalid'),null);
 assert.equal(messageTime('2026-12-27T10:00:00Z').iso,'2026-12-27T10:00:00.000Z');
});

test('stream records thinking start and completion',()=>{
 const output={text:''},stream=createAgentStream(output,'pi');
 stream.consume({type:'message_start',message:{role:'assistant'}});
 stream.consume({type:'message_update',assistantMessageEvent:{type:'thinking_delta',contentIndex:0,delta:'Inspect'}});
 assert.ok(Number.isFinite(output.events[0].startedAt));
 stream.consume({type:'message_update',assistantMessageEvent:{type:'thinking_end',contentIndex:0,content:'Inspect'}});
 assert.ok(output.events[0].endedAt>=output.events[0].startedAt);
});
