import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createResearchSearch,duckDuckGoResults} from '../server/research-search.mjs';

const html='<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fstudy%3Fa%3D1%26b%3D2">Study &amp; results</a>';
function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'research-search-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
test('extracts public result links, unwraps redirects and deduplicates',()=>{
 const results=duckDuckGoResults(html+html+'<a class="result__a" href="javascript:alert(1)">Bad</a>');
 assert.deepEqual(results,[{url:'https://example.org/study?a=1&b=2',title:'Study & results'}]);
});
test('defaults to keyless DuckDuckGo and caches results',async t=>{
 let calls=0;
 const search=createResearchSearch({data:temp(t),env:{},fetcher:async url=>{
  calls++;assert.equal(url.hostname,'html.duckduckgo.com');assert.equal(url.searchParams.get('q'),'test query');
  return {ok:true,text:async()=>html};
 }});
 assert.equal(search.status().selected,'duckduckgo');assert.equal(search.status().configured,true);
 const signal=new AbortController().signal;
 assert.equal((await search.search('test query',signal)).length,1);
 await search.search('test query',signal);assert.equal(calls,1);
});
test('blocking responses fail clearly without retry or paid fallback',async t=>{
 let calls=0;
 const search=createResearchSearch({data:temp(t),env:{},fetcher:async()=>{calls++;return {ok:false,status:429};}});
 await assert.rejects(search.search('query',new AbortController().signal),e=>e.nonRetryable&&/limiting/.test(e.message));
 assert.equal(calls,1);
});
test('provider selection persists and an existing run can use its original provider',async t=>{
 const data=temp(t),env={WORKBENCH_VAULT_KEY:Buffer.alloc(32,1).toString('base64')};
 const search=createResearchSearch({data,env,fetcher:async url=>url.hostname==='api.search.brave.com'
  ?{ok:true,json:async()=>({web:{results:[{url:'https://example.org',title:'Brave'}]}})}
  :{ok:true,text:async()=>html}});
 search.configure('secret');assert.equal(search.status().selected,'brave');
 search.select('duckduckgo');
 assert.equal(createResearchSearch({data,env}).status().selected,'duckduckgo');
 assert.equal((await search.search('test',new AbortController().signal,'brave'))[0].title,'Brave');
});
