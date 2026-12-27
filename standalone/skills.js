import {normalizeSkill,parseSkillCreation,skillCreationGuide} from '../server/skill-definition.mjs';

const key='wb-standalone-skills';
export function createLocalSkills(storage=localStorage){
 function all(){
  const value=JSON.parse(storage.getItem(key)||'[]');
  if(!Array.isArray(value))throw Error('The saved skill library could not be read.');
  return value;
 }
 async function api(route,method='GET',values={}){
  if(route!=='skills')throw Error('Unknown skill operation.');
  const items=all();
  if(method==='GET')return items;
  const current=items.find(item=>item.id===values.id);
  if(method!=='POST'&&(!current||current.revision!==values.revision))throw Error('This skill changed. Reload the library.');
  if(method==='DELETE'){storage.setItem(key,JSON.stringify(items.filter(item=>item.id!==current.id)));return {ok:true};}
  if(!['POST','PATCH'].includes(method))throw Error('Unknown skill operation.');
  if(method==='POST'&&items.length>=100)throw Error('The library can hold up to 100 skills.');
  const normalized=normalizeSkill(values,method==='PATCH'?current:undefined);
  if(items.some(item=>item.name===normalized.name&&item.id!==current?.id))throw Error('A skill named /'+normalized.name+' already exists.');
  const saved={...normalized,id:current?.id||crypto.randomUUID(),revision:crypto.randomUUID()};
  const next=method==='POST'?[...items,saved]:items.map(item=>item.id===saved.id?saved:item);
  storage.setItem(key,JSON.stringify(next));return saved;
 }
 return {all,api};
}
export function skillCreateRequest(content){
 const match=content.match(/^\s*\/skill(?=\s|$)\s*([\s\S]*)$/i);
 return match?match[1].trim():null;
}
export function skillChatPrompt(description){return skillCreationGuide+'\n\nUser request:\n'+description;}
export async function saveGeneratedSkill(text,library){
 const result=parseSkillCreation(text);
 if(!result)return text.includes('?')?text:'No skill was saved. Describe the skill and try /skill again.';
 const saved=await library.api('skills','POST',result.skill);
 return [result.summary,`Saved /${saved.name} to Skills. Use /${saved.name} in future chats.`].filter(Boolean).join('\n\n');
}
export function skillReferences(content,library){
 const names=new Set([...content.matchAll(/(?:^|\s)\/([a-zA-Z0-9_-]+)(?=\s|$)/g)].map(match=>match[1].toLowerCase()));
 return library.all().filter(skill=>skill.enabled&&names.has(skill.name)).map(skill=>'\n\nSkill /'+skill.name+':\n'+skill.instructions).join('');
}
