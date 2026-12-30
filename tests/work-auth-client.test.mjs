import test from 'node:test';
import assert from 'node:assert/strict';

test('account client handles registration, login, refresh, recovery and logout',async()=>{
 const values=new Map(),requests=[];
 globalThis.window={};
 globalThis.location={origin:'http://localhost:4317',pathname:'/'};
 globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 globalThis.history={replaceState(){}};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  requests.push({url,options});
  const path=new URL(url).pathname;
  const result=path.endsWith('/signup')?{user:{id:'fixture'}}:
   path.endsWith('/token')?{access_token:'access',refresh_token:'refresh',expires_in:3600}:
   path.endsWith('/work_access_status')?{allowed:true,administrator:false}:{};
  return new Response(JSON.stringify(result),{status:200,headers:{'content-type':'application/json'}});
 };
 try{
  const auth=await import('../src/work-auth-client.js');
  assert.equal(await auth.register('user@example.com','password'),false);
  await auth.login('user@example.com','password');
  assert.equal(await auth.currentToken(),'access');
  assert.equal((await auth.accessStatus()).allowed,true);
  await auth.resetEmail('user@example.com');
  await auth.changePassword('new-password');
  await auth.acceptSession({access_token:'expired',refresh_token:'refresh',expires_at:1});
  assert.equal(await auth.currentToken(),'access');
  await auth.logout();assert.equal(values.size,0);
  assert(requests.some(r=>r.url.includes('grant_type=refresh_token')));
  assert(requests.some(r=>r.url.includes('/recover')));
  assert(requests.some(r=>r.url.includes('/logout')));
 }finally{
  globalThis.fetch=originalFetch;delete globalThis.window;delete globalThis.location;
  delete globalThis.localStorage;delete globalThis.history;
 }
});
