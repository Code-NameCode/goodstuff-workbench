import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkAuth} from '../server/work-auth.mjs';
import {sampleTokens,designSample} from '../src/design-sample.js';

const token='header.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.signature';
const request=(cookie='',origin='http://localhost:4317')=>({headers:{host:'localhost:4317',origin,cookie},socket:{}});
test('host sessions require online approval and are revoked on denial',async()=>{
 let allowed=true,checks=0;
 const auth=createWorkAuth({check:async t=>{assert.equal(t,token);checks++;return {allowed};}});
 let cookie;
 const res={setHeader:(key,value)=>{assert.equal(key,'Set-Cookie');cookie=value.split(';')[0];}};
 await auth.establish(request(),res,token);
 assert(await auth.verify(request(cookie)));
 assert.equal(checks,2);
 assert.equal(await auth.verify(request(cookie,'https://evil.example')),false);
 allowed=false;
 assert.equal(await auth.verify(request(cookie)),false);
 assert.equal(auth.active(),false);
 await assert.rejects(auth.establish(request(),res,token),/not approved/);
});
test('host session refresh retains sockets and logout invalidates the cookie',async()=>{
 const auth=createWorkAuth({check:async()=>({allowed:true})});let cookie;
 const res={setHeader:(_,value)=>{cookie=value.split(';')[0];}};
 await auth.establish(request(),res,token);const original=cookie;
 await auth.establish(request(cookie),res,token);assert.equal(cookie,original);
 auth.close(request(cookie),res);assert.equal(await auth.verify(request(original)),false);
});
test('offline checks fail closed',async()=>{
 let online=true,cookie;
 const auth=createWorkAuth({check:async()=>{if(!online)throw Error('offline');return {allowed:true};}});
 await auth.establish(request(),{setHeader:(_,v)=>{cookie=v.split(';')[0];}},token);
 online=false;assert.equal(await auth.verify(request(cookie)),false);
});

test('concurrent access checks share work and cannot revive a logged-out session',async()=>{
 let cookie,checks=0,release;
 const auth=createWorkAuth({check:async()=>{
  checks++;
  if(checks===1)return {allowed:true};
  return await new Promise(resolve=>{release=()=>resolve({allowed:true});});
 }});
 const response={setHeader:(_,value)=>{cookie=value.split(';')[0];}};
 await auth.establish(request(),response,token);
 const original=cookie;
 const first=auth.verify(request(original)),second=auth.verify(request(original));
 assert.equal(checks,2);
 auth.close(request(original),response);
 release();
 assert.deepEqual(await Promise.all([first,second]),[false,false]);
 assert.equal(await auth.verify(request(original)),false);
});
test('design samples keep semantic light colors and structural spacing',()=>{
 const tokens=[{name:'colors.dark.background',value:'#151515'},{name:'colors.light.background',value:'#ffffff'},
  {name:'colors.light.text',value:'#222222'},{name:'colors.light.surface',value:'#222222'},
  {name:'typography.letterSpacing',value:'0px'},{name:'colors.light.primary',value:'#aaffaa'}];
 assert.equal(sampleTokens(tokens).background,'#ffffff');
 const html=designSample(tokens);
 assert.match(html,/padding:20px/);assert.match(html,/gap:16px/);
 assert.match(html,/background:#222222;color:#ffffff/);
 assert.equal(sampleTokens([{name:'colors.dark.background',value:'#111111'}]).background,'#111111');
 assert(!designSample([{name:'colors.primary',value:'</style><script>bad</script>'}]).includes('<script>'));
});
