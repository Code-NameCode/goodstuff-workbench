import test from 'node:test';
import assert from 'node:assert/strict';
import {extractReadableReference,readPublicLink} from '../server/web-reference.mjs';

test('extracts article text without running scripts or retaining navigation',async()=>{
 const paragraph='The language supports systems programming and provides tools for building applications. '.repeat(8);
 const html='<html><head><title>Language guide</title><meta property="og:site_name" content="Example"></head><body>'+
  '<nav>Navigation menu <a href="/">Home</a></nav><article><h1>Language guide</h1><p>'+paragraph+'</p><p>'+paragraph+'</p></article>'+
  '<script>globalThis.__workbenchScriptRan=true</script></body></html>';
 const result=await extractReadableReference(html,'text/html','https://example.org/guide');
 assert.match(result.text,/systems programming/);assert.doesNotMatch(result.text,/Navigation menu|__workbenchScriptRan/);
 assert.equal(result.publisher,'Example');assert.equal(globalThis.__workbenchScriptRan,undefined);
});
test('retains plain text and rejects private URLs',async()=>{
 assert.equal((await extractReadableReference('Plain text','text/plain')).text,'Plain text');
 await assert.rejects(readPublicLink('http://127.0.0.1/'),/Private or local/);
});
