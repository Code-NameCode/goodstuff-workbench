import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileSessions} from '../src/session-state.js';
import {sampleTokens,designSample} from '../src/design-sample.js';
import {normalizeAppearance,applyAppearance} from '../src/themes.js';

test('a session creation survives stale snapshots until acknowledged; deletion then works',()=>{
 const session={id:'new',messages:[]},pending=new Map([['new',session]]);
 assert.deepEqual(reconcileSessions([],pending),[session]);
 assert.deepEqual(reconcileSessions([],pending),[session]);
 const updated={...session,status:'running'};
 assert.deepEqual(reconcileSessions([updated],pending),[updated]);
 assert.equal(pending.size,0);
 assert.deepEqual(reconcileSessions([],pending),[]);
});
test('width preferences migrate safely and remain independent',()=>{
 const value=normalizeAppearance({composerWidth:'wide',chatWidth:'invalid',font:'Lato',size:16});
 assert.equal(value.chatWidth,'medium');
 const css=new Map();applyAppearance(value,{style:{setProperty:(k,v)=>css.set(k,v)}});
 assert.equal(css.get('--composer-width'),'1440px');assert.equal(css.get('--chat-width'),'940px');
 assert.deepEqual(normalizeAppearance(null),{composerWidth:'medium',chatWidth:'medium'});
});
test('design sample accepts tokens and excludes executable metadata',()=>{
 const tokens=[{name:'colors.primary',value:'#aa33bb'},{name:'font.body',value:'</style><script>alert(1)</script>'},{name:'radius',value:'12px; color:red'}];
 assert.equal(sampleTokens(tokens).accent,'#aa33bb');
 assert.equal(sampleTokens(tokens).font,'system-ui');
 assert(!designSample(tokens).includes('<script>'));
 assert(designSample(tokens).includes("default-src 'none'"));
});
