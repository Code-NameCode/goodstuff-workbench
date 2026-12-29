import {seoInstructions} from '../server/seo-instructions.mjs';
import {runPiChat} from './pi-agent.js';

const key='wb-standalone-custom-agents';
const builtin={id:'seo',name:'SEO Agent',description:'Technical, on-page and local SEO audits',instructions:seoInstructions,model:'',builtin:true};
export function localCustomAgents(providers,selected){
 function list(){
  let saved=[];try{saved=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
  if(!Array.isArray(saved))saved=[];
  const seo=saved.find(a=>a.id==='seo');
  return [{...builtin,...(seo?{instructions:seo.instructions,model:seo.model,description:seo.description}:{} )},...saved.filter(a=>a.id!=='seo'&&!a.builtin)];
 }
 const save=rows=>localStorage.setItem(key,JSON.stringify(rows));
 const models=providers.filter(p=>p.enabled!==false).flatMap(p=>(p.models?.length?p.models:[p.model]).filter(Boolean).map(m=>({id:JSON.stringify([p.id,m]),label:p.name+' · '+m})));
 function connection(model){
  if(!model)return selected;
  const [id,name]=JSON.parse(model),p=providers.find(x=>x.id===id&&x.enabled!==false);
  if(!p||!(p.models?.length?p.models:[p.model]).includes(name))throw Error('The agent model is unavailable. Edit the agent to choose another.');
  return {...p,model:name};
 }
 async function api(route,method='GET',body={}){
  if(route==='composer/models?agent=pi')return {models};
  if(route==='custom-agents/draft'){
   const provider=connection(body.model);if(!provider?.model)throw Error('Configure a provider first.');
   const output=await runPiChat(provider,[{role:'user',content:'Create a custom agent configuration. Return only JSON with string fields name, description, instructions. Request: '+body.request}],AbortSignal.timeout(90000),()=>{},{textOnly:true});
   let draft;try{draft=JSON.parse(output.trim().replace(/^```(?:json)?\s*|\s*```$/g,''));}catch{throw Error('The model returned an invalid configuration. Try again.');}
   if(!draft.name||!draft.instructions)throw Error('Incomplete agent configuration');
   return {...draft,model:body.model||''};
  }
  const rows=list();if(method==='GET')return rows;
  const old=rows.find(a=>a.id===body.id);
  if(body.id&&!old)throw Error('Agent not found');
  if(method==='DELETE'){if(old.builtin)throw Error('Built-in agents cannot be deleted');save(rows.filter(a=>a.id!==old.id));return {ok:true};}
  const name=old?.builtin?old.name:String(body.name||'').trim();
  const instructions=String(body.instructions||'').trim();
  if(!name||name.length>100||!instructions||instructions.length>50000)throw Error('Enter a valid name and instructions');
  const next={id:old?.id||crypto.randomUUID(),name,instructions,description:String(body.description||'').slice(0,300),model:body.model||'',builtin:!!old?.builtin};
  save(old?rows.map(a=>a.id===old.id?next:a):[...rows,next]);return next;
 }
 return {api,connection,get:id=>list().find(a=>a.id===id)};
}
