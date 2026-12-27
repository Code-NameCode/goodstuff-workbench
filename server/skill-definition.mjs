// Shared by the desktop library and the standalone app.
export const skillCreationGuide=`Create one reusable Goodstuff-Work skill from the user's request. Do not use tools or modify project files. Return a brief summary followed by one fenced workbench-skill block containing valid JSON with operation "create", name, description, and instructions. Name must be a lowercase command slug. Description is one line explaining when to use it. Instructions must be complete, actionable Markdown for future agent runs. If the request lacks enough detail, ask a question instead of inventing a skill.`;
export const reservedSkillNames=new Set(['skill','skills','plan','build']);
export function normalizeSkill(values,current){
 if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Invalid skill');
 const {name,description,instructions,enabled=true}={...current,...values};
 const slug=typeof name==='string'?name.trim().toLowerCase().replace(/\s+/g,'-'):'';
 if(!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(slug))throw Error('Enter a skill name with up to 64 letters, numbers, hyphens, or underscores.');
 if(reservedSkillNames.has(slug))throw Error('/'+slug+' is reserved by Workbench.');
 if(typeof description!=='string'||!description.trim()||description.trim().length>240||/[\r\n]/.test(description))throw Error('Enter a one-line description of up to 240 characters.');
 if(typeof instructions!=='string'||!instructions.trim()||instructions.length>32000)throw Error('Enter skill instructions of up to 32,000 characters.');
 if(typeof enabled!=='boolean')throw Error('Choose whether the skill is enabled.');
 return {name:slug,description:description.trim(),instructions:instructions.trim(),enabled};
}
export function parseSkillCreation(text){
 const match=String(text||'').match(/(?:^|\r?\n)```workbench-skill[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*\s*$/);
 if(!match)return null;
 const value=JSON.parse(match[1]);
 if(value.operation!=='create')throw Error('The agent did not return a new skill.');
 return {skill:normalizeSkill(value),summary:text.slice(0,match.index).trim(),block:match[0]};
}
