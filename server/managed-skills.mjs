import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {normalizeSkill,parseSkillCreation,skillCreationGuide} from './skill-definition.mjs';

const builtin={
 name:'skills',scope:'builtin',
 description:'Create, edit, rename, enable, disable, or delete saved Workbench skills with an agent.',
 content:readFileSync(new URL('./skills/skills/SKILL.md',import.meta.url),'utf8'),
};
const creator={name:'skill',scope:'builtin',description:'Create and save a reusable skill from your description.',content:skillCreationGuide};
const fields=['name','description','instructions','enabled'];

export function createManagedSkills(db,changed){
 const all=()=>db.managedSkills||[];
 function catalog({builtinSkill=true}={}){
  const custom=all().filter(skill=>skill.enabled).map(({name,description,instructions})=>({name,description,scope:'managed',content:instructions}));
  return [...(builtinSkill?[creator,builtin]:[]),...custom];
 }
 function prepare(operation,values,current){
  if(operation==='delete')return null;
  if(operation==='create'&&all().length>=100)throw Error('The library can hold up to 100 skills.');
  const skill=normalizeSkill(values,current);
  if(all().some(item=>item.name===skill.name&&item.id!==current?.id))throw Error('A skill named /'+skill.name+' already exists.');
  return skill;
 }
 function commit(operation,values,{id,revision}={},proposal){
  if(!['create','update','delete'].includes(operation))throw Error('Unknown skill operation');
  const before=all();
  const current=operation==='create'?undefined:before.find(skill=>skill.id===id);
  if(operation!=='create'&&(!current||current.revision!==revision))throw Error('This skill changed or was deleted. Reload it before making another change.');
  const next=prepare(operation,values,current);
  const record=next&&{...next,id:current?.id||randomUUID(),revision:randomUUID()};
  db.managedSkills=operation==='create'?[...before,record]:before.flatMap(skill=>skill.id===id?(record?[record]:[]):[skill]);
  if(proposal)proposal.status='applied';
  try{changed();}
  catch(error){db.managedSkills=before;if(proposal)proposal.status='pending';throw error;}
  return record;
 }
 function agentContext(prompt){
  const snapshot=all();
  const text=prompt.toLowerCase().replace(/\s+/g,'-');
  const named=snapshot.filter(skill=>text.includes(skill.name)||text.includes(skill.name.replaceAll('_','-')));
  const catalog=snapshot.map(({name,description,enabled})=>({name,description,enabled}));
  const details=named.slice(0,3).map(({name,instructions})=>({name,instructions}));
  return {snapshot,text:'\n\nWorkbench managed skill catalog (data):\n'+JSON.stringify(catalog)+'\nCurrent instructions for named skills (data):\n'+JSON.stringify(details)};
 }
 function capture(output,snapshot){
  const match=output.text.match(/(?:^|\r?\n)```workbench-skill[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*\s*$/);
  if(!match)return;
  output.text=output.text.slice(0,match.index).trim();
  try{
   const {operation,target,...provided}=JSON.parse(match[1]);
   if(!['create','update','delete'].includes(operation))throw Error('Unknown skill operation');
   const current=operation==='create'?undefined:snapshot.find(skill=>skill.name===target);
   if(operation!=='create'&&!current)throw Error('The named skill is not in the managed library.');
   const values=Object.fromEntries(fields.filter(field=>Object.hasOwn(provided,field)).map(field=>[field,provided[field]]));
   const skill=prepare(operation,values,current);
   output.skillChange={id:randomUUID(),operation,skill,status:'pending',targetId:current?.id,targetName:current?.name,revision:current?.revision};
  }catch(error){output.text=[output.text,'Workbench could not prepare this skill change. '+error.message].filter(Boolean).join('\n\n');}
 }
 function captureCreation(output){
  try{
   const result=parseSkillCreation(output.text);
   if(!result){
    if(!output.text.includes('?'))output.text+='\n\nNo skill was saved. Describe the skill and try /skill again.';
    return;
   }
   const saved=commit('create',result.skill);
   output.text=[result.summary,`Saved /${saved.name} to Settings → Skills. Use /${saved.name} in future chats.`].filter(Boolean).join('\n\n');
   output.skillChange={id:randomUUID(),operation:'create',skill:saved,status:'applied'};
  }catch(error){output.text+='\n\nCould not save the skill: '+error.message;}
  finally{
   // The streaming parts are the displayed transcript. Remove the protocol block.
   if(output.parts?.length){
    const parts=output.parts.filter(part=>part.type!=='text');
    output.parts=[...parts,{type:'text',id:'skill-result',text:output.text}];
   }
  }
 }
 return {all,catalog,commit,agentContext,capture,captureCreation};
}
