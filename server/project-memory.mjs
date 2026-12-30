import {randomUUID} from 'node:crypto';
import {projectSessionRecall} from './project-recall.mjs';

const limit=80;
const sensitive=/(?:api[ _-]?key|password|secret|token|bearer|-----BEGIN|https?:\/\/|\b[A-Za-z0-9_-]{32,}\b)/i;
const normalize=text=>text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu,'').replace(/\s+/g,' ').trim();

// Learn only explicit user preferences and corrections. Never retain tool output or
// assistant guesses as facts about the user.
export function extractProjectLessons(text){
 if(typeof text!=='string')return [];
 return text.split(/(?<=[.!?])\s+|\n+/).map(line=>line.trim().replace(/^[-*]\s+/,''))
  .filter(line=>line.length>=12&&line.length<=350&&!sensitive.test(line)&&
   /\b(?:i (?:prefer|always|usually|normally|want you to|work with)|please (?:always|never|remember)|for this project|from now on|you (?:should|must|need to)|remember (?:that|to)|the (?:correct|preferred) (?:way|approach)|actually[, ]|that (?:was|is) (?:wrong|incorrect))\b/i.test(line))
  .slice(0,5);
}

export function createProjectMemory({db,findProject,changed}){
 const get=id=>{findProject(id);return db.projectMemory?.[id]||{enabled:true,entries:[]};};
 function save(id,value){
  const previous=db.projectMemory;
  db.projectMemory={...previous,[id]:value};
  try{changed();}catch(error){db.projectMemory=previous;throw error;}
  return value;
 }
 function learn(id,text,sessionId){
  const current=get(id);
  if(!current.enabled)return current;
  const known=new Set(current.entries.map(entry=>normalize(entry.text)));
  const additions=extractProjectLessons(text).filter(line=>{
   const key=normalize(line);if(known.has(key))return false;known.add(key);return true;
  }).map(line=>({id:randomUUID(),text:line,source:'learned',sessionId:sessionId||null,updated:new Date().toISOString()}));
  if(!additions.length)return current;
  return save(id,{...current,entries:[...current.entries,...additions].slice(-limit)});
 }
 function update(id,action,{entryId,text,enabled}={}){
  const current=get(id);
  if(action==='toggle'){
   if(typeof enabled!=='boolean')throw Error('Choose whether memory is enabled.');
   return save(id,{...current,enabled});
  }
  if(action==='remove'){
   if(!current.entries.some(entry=>entry.id===entryId))throw Error('Memory entry not found.');
   return save(id,{...current,entries:current.entries.filter(entry=>entry.id!==entryId)});
  }
  if(action==='clear')return save(id,{...current,entries:[]});
  if(action==='add'||action==='edit'){
   if(typeof text!=='string'||!text.trim()||text.trim().length>500||sensitive.test(text))throw Error('Enter a short memory without credentials or links.');
   if(action==='edit'&&!current.entries.some(entry=>entry.id===entryId))throw Error('Memory entry not found.');
   if(action==='add'&&current.entries.length>=limit)throw Error('Memory is full. Remove an entry first.');
   const entry={id:action==='edit'?entryId:randomUUID(),text:text.trim(),source:'manual',updated:new Date().toISOString()};
   return save(id,{...current,entries:action==='edit'?current.entries.map(item=>item.id===entryId?entry:item):[...current.entries,entry]});
  }
  throw Error('Unknown memory action.');
 }
 function prompt(id){
  const {enabled,entries}=get(id);
  if(!enabled||!entries.length)return '';
  return '\n\nProject memory (user preferences and corrections for this project only). Use as guidance; verify code and follow the current request. Check changes for small mistakes relevant to these notes.\n'+entries.map(entry=>'- '+entry.text).join('\n');
 }
 function removeProject(id){if(db.projectMemory)delete db.projectMemory[id];}
 function recall(id,sessionId,prompt){
  return get(id).enabled?projectSessionRecall(db.sessions||[],{projectId:id,sessionId,prompt}):'';
 }
 return {get,learn,update,prompt,recall,removeProject};
}
