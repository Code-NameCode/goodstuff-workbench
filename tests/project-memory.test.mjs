import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectMemory,extractProjectLessons} from '../server/project-memory.mjs';

function fixture(){
 const db={};let writes=0;
 const memory=createProjectMemory({db,findProject:id=>{if(!['a','b'].includes(id))throw Error('Project not found');return {id};},changed:()=>writes++});
 return {db,memory,writes:()=>writes};
}
test('learns explicit user preferences and corrections without credentials',()=>{
 assert.deepEqual(extractProjectLessons('Fix the button. I prefer compact layouts. Please remember to test on Windows. My password is abc123.'),[
  'I prefer compact layouts.','Please remember to test on Windows.'
 ]);
});
test('memory is isolated, deduplicated, editable and can be disabled',()=>{
 const {memory,writes}=fixture();
 memory.learn('a','I prefer compact layouts.','session-1');
 memory.learn('a','I prefer compact layouts.','session-2');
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
