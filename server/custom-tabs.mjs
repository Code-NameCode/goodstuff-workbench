import {randomUUID} from 'node:crypto';
import {tabTypes,tabIcons,tabName,validateTabState} from './custom-tab-schema.mjs';

export function createCustomTabs({db,activeProject,changed}){
 const records=()=>db.customTabs??=[];
 function list(projectId){activeProject(projectId);return records().filter(t=>t.projectId===projectId);}
 function read(projectId,id){const tab=list(projectId).find(t=>t.id===id);if(!tab)throw Error('Tab not found in this project.');return tab;}
 function create(projectId,{name,type,config,icon,description}){
  activeProject(projectId);
  const prompt=typeof description==='string'?description.trim().slice(0,8000):'';
  type=type||( /\b(todo|to-do|tasks?|checklist|tracker)\b/i.test(prompt)?'todo':'whiteboard');
  if(!Object.hasOwn(tabTypes,type))throw Error('Unknown tab type.');
  if(icon&&!tabIcons.includes(icon))throw Error('Unknown tab icon.');
  let initial=tabTypes[type].initial();
  if(prompt&&config===undefined){
   const lines=prompt.split(/\n/).map(s=>s.replace(/^\s*[-*•\d.)]+\s*/,'').trim()).filter(Boolean).slice(0,50);
   if(type==='todo')initial.items=lines.map(text=>({id:randomUUID(),text,priority:'medium',status:'todo'}));
   else initial.nodes=lines.map((text,i)=>({id:randomUUID(),type:'sticky',text,x:(i%3)*210,y:Math.floor(i/3)*130}));
  }
  const tab={id:randomUUID(),projectId,name:tabName(name||prompt.slice(0,80)||tabTypes[type].label),type,icon:icon||tabTypes[type].icon,revision:1,state:validateTabState(type,config??initial),updated:new Date().toISOString()};
  records().push(tab);changed();return tab;
 }
 function update(projectId,id,{revision,payload}){
  const tab=read(projectId,id);
  if(revision!==tab.revision)throw Error('Tab changed. Refresh and retry your edit.');
  if(!payload||typeof payload!=='object')throw Error('Invalid update.');
  const next=structuredClone(tab.state);
  if(payload.state!==undefined)Object.assign(next,payload.state);
  if(payload.operations!==undefined){
   if(!Array.isArray(payload.operations)||payload.operations.length>2000)throw Error('Invalid operations.');
   for(const op of payload.operations){
    const collection=op.collection;
    if(!Object.hasOwn(next,collection)||!['upsert','remove'].includes(op.action))throw Error('Invalid operation.');
    const items=next[collection];
    if(op.action==='remove'){
     next[collection]=items.filter(i=>i.id!==op.id);
     if(collection==='nodes')next.edges=next.edges.filter(e=>e.from!==op.id&&e.to!==op.id);
    }else{
     if(!op.item?.id)throw Error('Item ID required.');
     const index=items.findIndex(i=>i.id===op.item.id);
     if(index<0)items.push(op.item);else items[index]={...items[index],...op.item};
    }
   }
  }
  const state=validateTabState(tab.type,next),name=payload.name===undefined?tab.name:tabName(payload.name);
  Object.assign(tab,{state,name,revision:tab.revision+1,updated:new Date().toISOString()});changed();return tab;
 }
 function remove(projectId,id,revision){const tab=read(projectId,id);if(revision!==tab.revision)throw Error('Tab changed. Refresh and retry.');db.customTabs=records().filter(t=>t.id!==id);changed();return {ok:true};}
 return {list,read,create,update,remove};
}
