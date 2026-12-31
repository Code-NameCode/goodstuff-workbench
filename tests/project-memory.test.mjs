import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectMemory,extractProjectLessons} from '../server/project-memory.mjs';

function fixture(){
 const db={};let writes=0;
 const memory=createProjectMemory({db,findProject:id=>{if(!['a','b'].includes(id))throw Error('Project not found');return {id};},changed:()=>writes++});
 return {db,memory,writes:()=>writes};
}
test('learns only explicit requests to remember without credentials',()=>{
 assert.deepEqual(extractProjectLessons('Actually change it to opencode darkmode. I prefer compact layouts. Please remember to test on Windows. My password is abc123.'),[
  'Please remember to test on Windows.'
 ]);
});
test('memory is isolated, deduplicated, editable and can be disabled',()=>{
 const {memory,writes}=fixture();
 memory.learn('a','Please remember that I prefer compact layouts.','session-1');
 memory.learn('a','Please remember that I prefer compact layouts.','session-2');
 assert.equal(memory.get('a').entries.length,1);
 assert.equal(memory.get('b').entries.length,0);
 assert.match(memory.prompt('a'),/compact layouts/);
 assert.equal(memory.prompt('b'),'');
 const entryId=memory.get('a').entries[0].id;
 memory.update('a','edit',{entryId,text:'Use accessible controls.'});
 assert.match(memory.prompt('a'),/accessible controls/);
 memory.update('a','toggle',{enabled:false});
 const before=writes();
 memory.learn('a','I prefer large buttons.');
 assert.equal(writes(),before);
 assert.equal(memory.prompt('a'),'');
 memory.update('a','remove',{entryId});
 assert.equal(memory.get('a').entries.length,0);
 assert.throws(()=>memory.update('b','add',{text:'API key is secret'}));
 assert.throws(()=>memory.get('missing'));
});

test('legacy task corrections stay inactive in fresh and resumed context',()=>{
 const {db,memory}=fixture();
 db.projectMemory={a:{enabled:true,entries:[
  {id:'old',source:'learned',text:'actually change it to opencode darkmode'},
  {id:'manual',source:'manual',text:'Use accessible controls.'},
  {id:'explicit',source:'learned',text:'Please remember that I prefer compact layouts.'}
 ]}};
 assert.equal(memory.get('a').entries[0].inactive,true);
 assert.doesNotMatch(memory.snapshot('a'),/opencode darkmode/);
 assert.match(memory.snapshot('a'),/accessible controls|compact layouts/);
 assert.deepEqual(extractProjectLessons('actually change it to opencode darkmode'),[]);
 memory.update('a','edit',{entryId:'old',text:'Use dark mode for this project.'});
 assert.match(memory.prompt('a'),/Use dark mode/);
 memory.update('a','toggle',{enabled:false});
 assert.match(memory.snapshot('a'),/no active saved preferences/);
 assert.doesNotMatch(memory.snapshot('a'),/Use dark mode/);
});

test('recalls the most recent completed conversation in the same project',()=>{
 const {db,memory,writes}=fixture();
 const record=(id,projectId,title,updated,reply,status='completed')=>({id,projectId,title,updated,status,messages:[
  {role:'user',text:'Choose a release branch',attachments:[{text:'Hidden attachment'}]},
  {role:'assistant',text:reply,events:[{text:'Hidden tool output'}]}
 ]});
 db.sessions=[
  record('previous','a','Release decisions','2026-12-27','Use the juniper branch.\nAuthorization: Bearer private-value'),
  record('older','a','Old branch','2026-12-26','Use the maple branch.'),
  record('other','b','Another project','2026-12-29','Use the oak branch.'),
  record('failed','a','Failed run','2026-12-29','Do not use this failure.','failed'),
  record('current','a','Current session','2026-12-29','This session is excluded.')
 ];
 const context=memory.recall('a','current','What did we do in the previous session?');
 assert.match(context,/Release decisions · 2026-12-27/);assert.match(context,/juniper/);
 assert.doesNotMatch(context,/maple|oak|private-value|Hidden|excluded|Failed/);
 assert.equal(memory.recall('a','current','Choose a release branch for this new build.'),'');
 assert.equal(memory.recall('a','current','Continue testing the release branch.'),'');
 assert.match(memory.recall('a','current','Can you recall our release branch decision?'),/juniper/);
 assert.equal(writes(),0);
 memory.update('a','toggle',{enabled:false});
 assert.equal(memory.recall('a','current','What did we do last time?'),'');
 memory.update('a','toggle',{enabled:true});
 db.sessions=db.sessions.filter(session=>session.id!=='previous');
 assert.match(memory.recall('a','current','What did we do last time?'),/maple/);
});
