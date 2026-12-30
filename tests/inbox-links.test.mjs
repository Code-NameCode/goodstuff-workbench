import test from 'node:test';
import assert from 'node:assert/strict';
import {inboxCounts,needsInboxReview,unreadInboxUpdate} from '../server/inbox-types.mjs';
import {createWorkspace} from '../server/workspace.mjs';
import {linkedContext,promptLinks} from '../server/prompt-links.mjs';
import {extractReference,publicAddress,readPublicLink} from '../server/web-reference.mjs';

test('inbox separates old notifications from decisions and reads updates in bulk',()=>{
 const db={inbox:[
  {id:'a',kind:'run',status:'pending'}, {id:'b',kind:'artifact',status:'unread'},
  {id:'c',kind:'diff',status:'pending'}, {id:'d',kind:'self-update',status:'pending'}
 ]};
 let changes=0;
 const ws=createWorkspace({db,findProject:()=>({}),safeFile:()=>'',changed:()=>changes++,broadcast:()=>{}});
 assert.deepEqual(inboxCounts(db.inbox),{review:2,updates:2});
 assert.throws(()=>ws.readUpdates(['a','c']));
 ws.readUpdates(['a','b']);
 assert.equal(changes,1);assert.deepEqual(inboxCounts(db.inbox),{review:2,updates:0});
 assert(needsInboxReview(db.inbox[2]));assert(!unreadInboxUpdate(db.inbox[0]));
 assert.throws(()=>ws.decide('b','approve'));
 ws.markReviewsSeen(['c','d']);
 assert.deepEqual(inboxCounts(db.inbox),{review:0,updates:0});
 assert(needsInboxReview(db.inbox[2]));
 ws.decide('c','reopen');
 assert.deepEqual(inboxCounts(db.inbox),{review:1,updates:0});
});

test('Clear All dismisses only visible notifications and resolved history in scope',()=>{
 const db={projects:[{id:'a'},{id:'b'},{id:'archive',archivedAt:'2026-12-29'}],inbox:[
  {id:'notice',projectId:'a',kind:'run',status:'unread',key:'research:notice'},
  {id:'resolved',projectId:'a',kind:'diff',status:'approved'},
  {id:'approval',projectId:'a',kind:'diff',status:'pending'},
  {id:'other',projectId:'b',kind:'run',status:'unread'},
  {id:'hidden',projectId:'archive',kind:'run',status:'unread'}
 ]};
 let saves=0,broadcasts=0;
 const workspace=createWorkspace({db,findProject:id=>db.projects.find(project=>project.id===id),safeFile:()=>'',changed:()=>saves++,broadcast:()=>broadcasts++});
 assert.deepEqual(workspace.clearInbox('a'),{cleared:2});
 assert.deepEqual(db.inbox.filter(item=>item.dismissedAt).map(item=>item.id),['notice','resolved']);
 assert.deepEqual(inboxCounts(db.inbox),{review:1,updates:2});
 assert.equal(workspace.card({projectId:'a',kind:'run',key:'research:notice'}).id,'notice');
 assert.deepEqual(workspace.clearInbox('a'),{cleared:0});
 assert.equal(saves,1);assert.equal(broadcasts,1);
 assert.deepEqual(workspace.clearInbox(null),{cleared:1});
 assert.equal(db.inbox.find(item=>item.id==='hidden').dismissedAt,undefined);
});

test('arbitrary links carry source text and report failures',async()=>{
 const url='https://example.org/guide';
 assert.deepEqual(promptLinks('Read [guide]('+url+') and '+url+'.'),[url]);
 assert.deepEqual(promptLinks('Read goodstuffdesigns.co.za and src/main.jsx or index.html'),['https://goodstuffdesigns.co.za']);
 const context=await linkedContext('Read '+url,{readWeb:async()=>({title:'Guide',text:'Actual page content',finalUrl:url})});
 assert.match(context,/Actual page content/);assert.match(context,/untrusted reference data/);
 const unavailable=await linkedContext('Read '+url,{readWeb:async()=>{throw Error('HTTP 403');}});
 assert.match(unavailable,/HTTP 403 unavailable/);
 assert.equal(extractReference('<html><title>Guide &amp; more</title><script>bad()</script><p>Hello&nbsp;world</p></html>','text/html').title,'Guide & more');
 assert(!extractReference('<html><script>bad()</script><p>Hello</p></html>','text/html').text.includes('bad()'));
 for(const address of ['127.0.0.1','10.0.0.1','169.254.169.254','::1','::ffff:127.0.0.1','192.168.1.1'])assert.equal(publicAddress(address),false);
 assert.equal(publicAddress('8.8.8.8'),true);
 await assert.rejects(readPublicLink('http://127.0.0.1/'),/Private or local/);
});
