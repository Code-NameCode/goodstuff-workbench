import test from 'node:test';
import assert from 'node:assert/strict';
import {changePreview,makeChangePatch} from '../src/change-preview.mjs';

test('legacy before and after references show changed lines with line numbers',()=>{
 const p=changePreview('Before:\nalpha\nold\n\nAfter:\nalpha\nnew');
 assert.equal(p.added,1);
 assert.equal(p.removed,1);
 assert.deepEqual(p.hunks[0].rows.filter(r=>r.type!==' '),[
  {type:'-',old:2,text:'old'},{type:'+',next:2,text:'new'}
 ]);
});
test('unified patches and CRLF inputs are supported',()=>{
 const p=changePreview(makeChangePatch('one\r\ntwo\r\n','one\r\nthree\r\n'));
 assert.equal(p.added,1);
 assert.equal(p.removed,1);
 assert.equal(changePreview('plain text'),null);
});
test('unchanged files have no hunks',()=>{
 assert.equal(changePreview(makeChangePatch('same','same')),null);
});
