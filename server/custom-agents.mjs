import {randomUUID} from 'node:crypto';
import {validModel} from './composer.mjs';

import {seoInstructions} from './seo-instructions.mjs';
export {seoInstructions};

export function createCustomAgents(db,save){
 if(!Array.isArray(db.customAgents))db.customAgents=[];
 const builtin={id:'seo',name:'SEO Agent',description:'Technical, on-page and local SEO audits',instructions:seoInstructions,model:'',builtin:true};
 if(!db.customAgents.some(a=>a.id==='seo'))db.customAgents.unshift(builtin);
 function get(id){const a=db.customAgents.find(x=>x.id===id);if(!a)throw Error('Agent not found');return a;}
 function upsert(input,id){
  const old=id?get(id):null;
  const name=old?.builtin?old.name:String(input.name??old?.name??'').trim();
  const instructions=String(input.instructions??old?.instructions??'').trim();
  const model=String(input.model??old?.model??'');
  if(!name||name.length>100||!instructions||instructions.length>50000)throw Error('Enter a name and instructions within the allowed length');
  if(model&&!validModel(model))throw Error('Invalid model ID');
  const agent={id:old?.id||randomUUID(),name,description:String(input.description??old?.description??'').slice(0,300),instructions,model,builtin:old?.builtin===true};
  if(old)Object.assign(old,agent);else db.customAgents.push(agent);
  save();return agent;
 }
 function remove(id){const a=get(id);if(a.builtin)throw Error('Built-in agents cannot be deleted');db.customAgents=db.customAgents.filter(x=>x.id!==id);save();return {ok:true};}
 return {get,upsert,remove,list:()=>db.customAgents};
}
