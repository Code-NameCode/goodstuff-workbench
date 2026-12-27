import test from 'node:test';
import assert from 'node:assert/strict';
import {captureTarget} from '../server/page-capture.mjs';

test('screenshot follow-ups use the most recent user-provided page',()=>{
 const history=[{role:'user',text:'Summarize https://example.com/guide'},{role:'assistant',text:'Summary'},{role:'user',text:'get me a screenshot of the page'}];
 assert.deepEqual(captureTarget('get me a screenshot of the page',history),{url:'https://example.com/guide'});
 assert.deepEqual(captureTarget('Take a screenshot of https://example.org/'),{url:'https://example.org/'});
 assert.match(captureTarget('get me a screenshot of the page',[]).error,/URL/);
 assert.match(captureTarget('take a screenshot',[{role:'user',text:'https://a.com and https://b.com'}]).error,/multiple/);
 assert.equal(captureTarget('Take a screenshot of the page and update the website',history),null);
});
