import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleWorkspace,projectSidebarSessions} from '../src/sidebar-state.mjs';

test('paused Workbench project is hidden without mutating stored data',()=>{
 const state={projects:[{id:'self',kind:'self'},{id:'p'}],sessions:[{id:'a',projectId:'self'},{id:'b',projectId:'p'}],
  inbox:[{kind:'self-update'},{kind:'run',projectId:'p'}]};
 const visible=visibleWorkspace(state);
 assert.deepEqual(visible.projects.map(p=>p.id),['p']);
 assert.deepEqual(visible.sessions.map(s=>s.id),['b']);
 assert.equal(visible.inbox.length,1);assert.equal(state.projects.length,2);
});
test('pinned projects include every session and inherit pin state',()=>{
 const sessions=Array.from({length:13},(_,i)=>({id:String(i),projectId:'p',updated:String(i).padStart(2,'0')}));
 sessions.push({id:'other',projectId:'q'});
 assert.equal(projectSidebarSessions(sessions,{id:'p',pinned:true}).length,13);
 assert.equal(projectSidebarSessions(sessions,{id:'p',pinned:false}).length,10);
 assert.equal(projectSidebarSessions(sessions,{id:'q',pinned:true})[0].id,'other');
});
