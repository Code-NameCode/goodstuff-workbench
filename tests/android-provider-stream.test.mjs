import test from 'node:test';
import assert from 'node:assert/strict';

const calls=[];
globalThis.window={GoodstuffNetwork:{
 request:(...args)=>calls.push(['request',...args]),
 cancel:id=>calls.push(['cancel',id])
}};
const {androidProviderFetch}=await import('../standalone/android-fetch.js');
const url='https://opencode.ai/inference/go/v1/chat/completions';
const emit=(id,phase,status=200,data='')=>window.goodstuffNativeStream(id,phase,status,'text/event-stream',data);
const chunk=text=>Buffer.from(text).toString('base64');

test('native responses deliver chunks before the request completes',async()=>{
 const result=androidProviderFetch(url,{method:'POST',body:'{}',headers:{Authorization:'Bearer test'}});
 const id=calls.at(-1)[1];
 emit(id,'headers');
 const response=await result,reader=response.body.getReader();
 assert.equal(response.headers.get('content-type'),'text/event-stream');
 emit(id,'chunk',200,chunk('data: first\n\n'));
 assert.equal(Buffer.from((await reader.read()).value).toString(),'data: first\n\n');
 emit(id,'chunk',200,chunk('data: second\n\n'));
 emit(id,'end');
 assert.equal(Buffer.from((await reader.read()).value).toString(),'data: second\n\n');
 assert.equal((await reader.read()).done,true);
});

test('aborting cancels native work before and after headers',async()=>{
 const early=new AbortController();
 const first=androidProviderFetch(url,{signal:early.signal});
 const firstId=calls.at(-1)[1];early.abort();
 await assert.rejects(first,{name:'AbortError'});
 assert.deepEqual(calls.at(-1),['cancel',firstId]);
 const late=new AbortController();
 const second=androidProviderFetch(url,{signal:late.signal});
 const secondId=calls.at(-1)[1];emit(secondId,'headers');
 const reader=(await second).body.getReader();late.abort();
 await assert.rejects(reader.read(),{name:'AbortError'});
 assert.deepEqual(calls.at(-1),['cancel',secondId]);
});

test('native errors reach both fetch and stream consumers',async()=>{
 const first=androidProviderFetch(url);
 emit(calls.at(-1)[1],'error',0,'connection failed');
 await assert.rejects(first,/connection failed/);
 const second=androidProviderFetch(url);
 const id=calls.at(-1)[1];emit(id,'headers');
 const response=await second;emit(id,'error',200,'stream failed');
 await assert.rejects(response.text(),/stream failed/);
});

test('cancelling a response body stops native work',async()=>{
 const result=androidProviderFetch(url);
 const id=calls.at(-1)[1];emit(id,'headers');
 await (await result).body.cancel();
 assert.deepEqual(calls.at(-1),['cancel',id]);
});
