import test from 'node:test';
import assert from 'node:assert/strict';
import {createCustomAgents} from '../server/custom-agents.mjs';

test('SEO is protected and its instructions remain editable',()=>{
 const db={};let saves=0;const agents=createCustomAgents(db,()=>saves++);
 const seo=agents.get('seo');
 assert.equal(seo.builtin,true);
 assert.match(seo.instructions,/Tier 3/);
 agents.upsert({name:'Renamed',instructions:'My audit rules',model:'provider/model'},'seo');
 assert.equal(agents.get('seo').name,'SEO Agent');
 assert.equal(agents.get('seo').instructions,'My audit rules');
 assert.throws(()=>agents.remove('seo'));
 assert.equal(createCustomAgents(db,()=>{}).list().length,1);
 assert.equal(saves,1);
});
test('custom agents can be renamed, assigned models and deleted',()=>{
 const agents=createCustomAgents({},()=>{});
 const item=agents.upsert({name:'Writer',instructions:'Write clearly',model:'provider/model'});
 agents.upsert({name:'Editor'},item.id);
 assert.equal(agents.get(item.id).name,'Editor');
 assert.equal(agents.get(item.id).model,'provider/model');
 agents.remove(item.id);
 assert.throws(()=>agents.get(item.id));
 assert.throws(()=>agents.upsert({name:'Invalid',instructions:'x',model:'bad model'}));
});
