import test from 'node:test';
import assert from 'node:assert/strict';
import {createManagedSkills} from '../server/managed-skills.mjs';
import {parseSkillCreation,normalizeSkill} from '../server/skill-definition.mjs';
import {createLocalSkills,skillCreateRequest,saveGeneratedSkill,skillReferences} from '../standalone/skills.js';

const definition={operation:'create',name:'release-review',description:'Review releases.',instructions:'Check changes and report regressions.'};
const response='Here is the skill.\n\n```workbench-skill\n'+JSON.stringify(definition)+'\n```';

test('desktop /skill saves a reusable enabled skill and updates displayed streaming parts',()=>{
 const db={},library=createManagedSkills(db,()=>{});
 assert.ok(library.catalog().some(skill=>skill.name==='skill'));
 const output={text:response,parts:[{type:'text',id:'first',text:response}]};
 library.captureCreation(output);
 assert.equal(db.managedSkills[0].name,'release-review');
 assert.equal(db.managedSkills[0].enabled,true);
 assert.equal(output.skillChange.status,'applied');
 assert.match(output.text,/Saved \/release-review/);
 assert.doesNotMatch(output.parts[0].text,/workbench-skill/);
 const duplicate={text:response};library.captureCreation(duplicate);
 assert.match(duplicate.text,/Could not save/);assert.equal(db.managedSkills.length,1);
});

test('invalid or incomplete output never creates a skill',()=>{
 const db={},library=createManagedSkills(db,()=>{});
 library.captureCreation({text:'What should the skill do?'});
 library.captureCreation({text:'```workbench-skill\n{"operation":"delete"}\n```'});
 assert.equal(db.managedSkills,undefined);
 assert.throws(()=>normalizeSkill({...definition,name:'skill'}));
 assert.equal(parseSkillCreation('Please describe it.'),null);
});

test('standalone library persists, edits, disables and expands saved skills',async()=>{
 const data=new Map(),storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};
 const library=createLocalSkills(storage);
 assert.equal(skillCreateRequest('/skills'),null);assert.equal(skillCreateRequest('/skill Review releases'),'Review releases');
 assert.match(await saveGeneratedSkill(response,library),/Saved \/release-review/);
 const restored=createLocalSkills(storage),skill=restored.all()[0];
 assert.match(skillReferences('/release-review please',restored),/Check changes/);
 await restored.api('skills','PATCH',{id:skill.id,revision:skill.revision,enabled:false});
 assert.equal(skillReferences('/release-review',restored),'');
 const disabled=restored.all()[0];await restored.api('skills','DELETE',disabled);
 assert.deepEqual(restored.all(),[]);
});
