import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyAutomationSuggestions,localDayNumber} from '../src/automation-suggestions.mjs';

test('four distinct suggestions rotate daily and remain stable within the day',()=>{
 const state={projects:[{id:'p',name:'Web app'}],sessions:[{projectId:'p',title:'Fix failing tests'}]};
 const today=new Date(2026,11,27,10),tomorrow=new Date(2026,11,28,10);
 const first=dailyAutomationSuggestions(state,today,'p');
 assert.equal(first.length,4);
 assert.equal(new Set(first.map(x=>x.id)).size,4);
 assert.deepEqual(first,dailyAutomationSuggestions(state,new Date(2026,11,27,22),'p'));
 assert.equal(localDayNumber(tomorrow)-localDayNumber(today),1);
 const next=dailyAutomationSuggestions(state,tomorrow,'p');
 assert.equal(next[0].id,first[0].id);
 assert.ok(next.slice(1).every(x=>!first.some(y=>y.id===x.id)));
 assert.ok(first.every(x=>x.projectId==='p'));
});

test('suggestions use matching project activity and exclude the self-edit workspace',()=>{
 const state={projects:[{id:'self',name:'Tests',kind:'self'},{id:'a',name:'App'},{id:'b',name:'Site'}],
  sessions:[{projectId:'b',title:'Review GitHub commits',updated:'2026-12-27T12:00:00Z'}]};
 let sawGit=false;
 for(let i=0;i<7;i++){
  const suggestions=dailyAutomationSuggestions(state,new Date(2026,11,27+i),'a');
  assert.ok(suggestions.every(x=>x.projectId!=='self'));
  for(const idea of suggestions.filter(x=>['pr-review','branch-summary'].includes(x.id))){
   sawGit=true;assert.equal(idea.projectId,'b');
  }
 }
 assert.ok(sawGit);
});
