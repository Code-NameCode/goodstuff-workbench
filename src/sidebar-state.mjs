import {byActivity} from './session-time.mjs';

// Keep the editable Workbench checkout intact while its UI is paused.
export function visibleWorkspace(state){
 const hidden=new Set((state.projects||[]).filter(p=>p.kind==='self').map(p=>p.id));
 const next={...state,projects:(state.projects||[]).filter(p=>!hidden.has(p.id))};
 for(const key of ['sessions','schedules','triggers','jobs','inbox','references','edits','tabs','customTabs'])
  if(Array.isArray(state[key]))next[key]=state[key].filter(item=>!hidden.has(item.projectId));
 if(next.inbox)next.inbox=next.inbox.filter(item=>item.kind!=='self-update');
 return next;
}
export function projectSidebarSessions(sessions,project){
 const items=byActivity(sessions.filter(s=>s.projectId===project.id));
 return project.pinned?items:items.slice(0,10);
}
