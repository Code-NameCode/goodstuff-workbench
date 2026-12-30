import {randomUUID} from 'node:crypto';

export const researchModes = [
 {id:'quick',name:'Quick Research',rounds:1,queries:3,documents:5},
 {id:'deep',name:'Deep Research',rounds:3,queries:4,documents:15},
 {id:'extended',name:'Enhanced Research',rounds:5,queries:5,documents:25}
];
export const enhancedHeader='![Goodstuff Work: Enhanced Research](enhanced-banner.svg)';
export const legacyExtendedMarkdown=['![Goodstuff Work: Extended Research](extended-banner.svg)','**{{title}}**<br>\nPrepared for {{prepared_for}} by {{author}} on {{date}}','> [!NOTE]\n> **Executive summary**<br>\n> {{summary}}','## 💰 Budget\n\n{{budget}}','## 🧩 Workstreams\n\n{{workstreams}}','## ⚠️ Options and risks\n\n{{risks}}','<details>\n<summary><b>Evidence and open questions</b></summary>\n\n{{sources}}\n\n{{questions}}\n\n</details>','---\n\n<sub>Goodstuff Work · {{confidentiality}}</sub>'].join('\n\n');
const layouts={
 quick:{
  sections:[['answer','The answer','Answer directly in two or three sentences.'],['question','Question',''],['findings','Key facts','Select up to four important verified facts.'],['confidence','Confidence',''],['sources','Sources','']],
  markdown:['![Goodstuff Work: Quick Research](quick-banner.svg)','**{{title}}**<br>\nPrepared for {{prepared_for}} by {{author}} on {{date}}','> [!TIP]\n> **⚡ The answer:** {{answer}}','## 🎯 Question\n\n{{question}}','## 🔑 Key facts\n\n{{findings}}','## 📶 Confidence\n\n{{confidence}}','## 🔗 Sources\n\n{{sources}}','---\n\n<sub>Goodstuff Work · {{confidentiality}}</sub>'].join('\n\n')
 },
 deep:{
  sections:[['summary','Summary and recommendation','Summarize the evidence and supported recommendation.'],['findings','Findings','Group findings by sub-question.'],['sources','Verification log',''],['disagreements','Where sources disagree',''],['next_steps','Next steps','Suggest evidence-based actions.']],
  markdown:['![Goodstuff Work: Deep Research](deep-banner.svg)','**{{title}}**<br>\nPrepared for {{prepared_for}} by {{author}} on {{date}}','> [!IMPORTANT]\n> **Summary and recommendation**<br>\n> {{summary}}','## 🔍 Findings\n\n{{findings}}','## ✅ Verification log\n\n{{sources}}','## ⚖️ Where sources disagree\n\n{{disagreements}}','## 🧭 Next steps\n\n{{next_steps}}','---\n\n<sub>Goodstuff Work · {{confidentiality}}</sub>'].join('\n\n')
 },
 extended:{
  sections:[['summary','Executive summary','Summarize the objective, conclusion and supported recommendation.'],['question','Research objective',''],['workstreams','Key findings','Group verified findings by theme.'],['risks','Options and risks','Identify supported options, risks and assumptions.'],['next_steps','Recommended actions',''],['method','Methodology',''],['limitations','Limitations',''],['sources','References',''],['questions','Open questions',''],['budget','Research resource usage','']],
  markdown:[enhancedHeader,'# {{title}}','**Research report**  \nPrepared for {{prepared_for}} · {{author}} · {{date}}  \n{{confidentiality}}','---','## Executive summary\n\n{{summary}}','## Research objective\n\n{{question}}','## Findings and analysis\n\n{{workstreams}}','## Options and risks\n\n{{risks}}','## Recommended actions\n\n{{next_steps}}','## Methodology\n\n{{method}}','## Limitations\n\n{{limitations}}','## References\n\n{{sources}}','## Open questions\n\n{{questions}}','<details>\n<summary>Appendix · Research resource usage</summary>\n\n{{budget}}\n\n</details>'].join('\n\n')
 }
};
const special=new Set(['sources','scope','limitations','questions']);
const brandedSpecial=new Set(['sources','question','confidence','disagreements','budget','questions','next_steps','risks','method','limitations']);
const metadataTokens=new Set(['prepared_for','author','date','confidentiality']);
export function researchDataSections(template){
 const excluded=template.format==='goodstuff-v1'?brandedSpecial:special;
 return template.sections.filter(s=>!excluded.has(s.id));
}
export function starterTemplate(mode){
 const spec=researchModes.find(m=>m.id===mode),layout=layouts[mode];
 if(!spec||!layout)throw Error('Unknown research mode');
 return {mode,name:spec.name,format:'goodstuff-v1',sections:layout.sections.map(([id,title,instruction])=>({id,title,instruction})),markdown:layout.markdown};
}
export function validateTemplate(input){
 const mode=String(input?.mode||'');
 if(!researchModes.some(m=>m.id===mode))throw Error('Unknown research mode');
 const format=input.format==='goodstuff-v1'?'goodstuff-v1':undefined;
 const name=String(input.name||'').trim();
 if(!name||name.length>80)throw Error('Enter a template name up to 80 characters');
 if(!Array.isArray(input.sections)||!input.sections.length||input.sections.length>20)throw Error('Use 1 to 20 sections');
 const seen=new Set();
 const sections=input.sections.map(s=>{
  const id=String(s.id||'').trim(),title=String(s.title||'').trim(),instruction=String(s.instruction||'').trim();
  if(!/^[a-z][a-z0-9_]{0,39}$/.test(id)||id==='title'||metadataTokens.has(id)||seen.has(id)||!title||title.length>120||instruction.length>1000)throw Error('Invalid or duplicate section');
  seen.add(id);return {id,title,instruction};
 });
 if(!seen.has('sources'))throw Error('Include a sources section');
 if(!researchDataSections({format,sections}).length)throw Error('Include at least one findings section');
 const markdown=String(input.markdown||'');
 if(!markdown||markdown.length>20000)throw Error('Template must contain 1 to 20,000 characters');
 const tokens=[...markdown.matchAll(/\{\{([^{}]+)\}\}/g)].map(m=>m[1]);
 if(markdown.replace(/\{\{[^{}]+\}\}/g,'').includes('{{')||markdown.replace(/\{\{[^{}]+\}\}/g,'').includes('}}'))throw Error('Malformed template placeholder');
 if(tokens.some(t=>t!=='title'&&!seen.has(t)&&!(format&&metadataTokens.has(t)))||sections.some(s=>tokens.filter(t=>t===s.id).length!==1)||tokens.filter(t=>t==='title').length!==1)throw Error('Use {{title}} once and each section placeholder once');
 return {mode,name,...(format?{format}:{}),sections,markdown};
}
export function templateVersion(input){
 return {...validateTemplate(input),id:randomUUID(),created:new Date().toISOString()};
}
const escapeText=v=>String(v??'').replace(/[\r\n]+/g,' ').replace(/([\\[\]<>|])/g,'\\$1').trim();
const urlForMarkdown=url=>String(url).replace(/[()\s]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase().padStart(2,'0'));
const table=(headers,rows)=>'| '+headers.join(' | ')+' |\n| '+headers.map(()=> '---').join(' | ')+' |\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\n');
function host(url){try{return new URL(url).hostname.replace(/^www\./,'');}catch{return 'Unknown publisher';}}

export function renderResearchReport(template,{title,question=title,claims=[],assignments={},sources=[],limitations=[],questions=[],method='',metadata={},usage={},groups={},actions=[],risks=[]}){
 const values={title:escapeText(title).slice(0,250)},cited=new Set();
 const sourceById=new Map(sources.map(s=>[s.id,s])),claimById=new Map(claims.map(c=>[c.id,c]));
 const selected=id=>(assignments[id]||[]).map(x=>claimById.get(x)).filter(Boolean);
 function links(c){
  const evidence=c.evidence||[{sourceId:c.sourceId}];
  return [...new Set(evidence.map(e=>e.sourceId))].map(id=>{
   const s=sourceById.get(id);if(!s)return '';
   cited.add(id);return '['+id+']('+urlForMarkdown(s.url)+')';
  }).filter(Boolean);
 }
 function line(c){const refs=links(c);return refs.length?escapeText(c.text)+' '+refs.join(' ')+(refs.length===1?' (single retrieved source)':''):'';}
 function bullets(list){return list.map(c=>line(c)).filter(Boolean).map(t=>'- '+t).join('\n')||'Insufficient verified evidence for this section.';}
 if(template.format!=='goodstuff-v1'){
  for(const s of template.sections){
   if(s.id==='sources')continue;
   if(s.id==='scope')values[s.id]=method||'Research method unavailable.';
   else if(s.id==='limitations')values[s.id]=limitations.length?limitations.map(x=>'- '+escapeText(x)).join('\n'):'No specific limitations identified within the research scope.';
   else if(s.id==='questions')values[s.id]=questions.length?questions.map(x=>'- '+escapeText(x)).join('\n'):'No additional questions recorded.';
   else values[s.id]=bullets(selected(s.id));
  }
  values.sources=sources.filter(s=>cited.has(s.id)).map(s=>'['+s.id+'] ['+escapeText(s.title)+']('+urlForMarkdown(s.url)+') · retrieved '+s.retrieved.slice(0,10)).join('\n')||'No verified sources cited.';
 }else{
  Object.assign(values,{prepared_for:escapeText(metadata.preparedFor||'Unspecified'),author:escapeText(metadata.author||'Goodstuff Work'),date:escapeText(metadata.date||new Date().toISOString().slice(0,10)),confidentiality:escapeText(metadata.confidentiality||'Unspecified confidentiality')});
  for(const s of researchDataSections(template)){
   const list=selected(s.id);
   if(['answer','summary'].includes(s.id))values[s.id]=list.slice(0,3).map(line).filter(Boolean).join(' ')||'Insufficient verified evidence to answer.';
   else if(s.id==='findings'&&template.mode==='deep'){
    const used=new Set(),allowed=new Set(list.map(c=>c.id));
    const blocks=(Array.isArray(groups.findings)?groups.findings:[]).slice(0,3).map(g=>{
     const items=(Array.isArray(g.claimIds)?g.claimIds:[]).filter(id=>allowed.has(id)&&!used.has(id)).map(id=>{used.add(id);return claimById.get(id);});
     return items.length?{heading:escapeText(g.heading||'Finding'),items}:null;
    }).filter(Boolean);
    const remaining=list.filter(c=>!used.has(c.id));
    if(remaining.length)blocks.push({heading:'Additional findings',items:remaining});
    values[s.id]=blocks.map((b,i)=>'### '+(i+1)+'. '+b.heading+'\n\n'+bullets(b.items)).join('\n\n')||bullets([]);
   }else if(s.id==='workstreams'){
    const allowed=new Set(list.map(c=>c.id)),used=new Set(),rows=[];
    const confidence=items=>items.some(c=>new Set((c.evidence||[]).map(e=>host(sourceById.get(e.sourceId)?.url))).size>=2)?'🟡 Medium':'🔴 Low';
    for(const g of (Array.isArray(groups.workstreams)?groups.workstreams:[]).slice(0,12)){
     const items=(Array.isArray(g.claimIds)?g.claimIds:[]).filter(id=>allowed.has(id)&&!used.has(id)).map(id=>{used.add(id);return claimById.get(id);});
     if(items.length)rows.push([escapeText(g.heading||'Workstream'),items.map(line).filter(Boolean).join(' '),confidence(items)]);
    }
    for(const c of list.filter(c=>!used.has(c.id)))rows.push(['Workstream '+(rows.length+1),line(c)||'Insufficient evidence',confidence([c])]);
    values[s.id]=template.markdown.includes('## Findings and analysis')
     ?rows.map(([heading,finding,confidence],i)=>'### '+(i+1)+'. '+heading+'\n\n'+finding+'\n\n*Evidence confidence: '+confidence.replace(/^[^a-zA-Z]+/,'')+'*').join('\n\n')||bullets([])
     :rows.length?table(['Workstream','Finding','Confidence'],rows):bullets([]);
   }else values[s.id]=bullets(s.id==='findings'&&template.mode==='quick'?list.slice(0,4):list);
  }
  const all=template.sections.flatMap(s=>selected(s.id));
  const unique=[...new Map(all.map(c=>[c.id,c])).values()];
  values.question=escapeText(question);
  values.method=escapeText(method||'The research used retrieved sources and checked claims against the available evidence.');
  values.limitations=limitations.length?limitations.map(x=>'- '+escapeText(x)).join('\n'):'No specific limitations were recorded.';
  const multi=unique.filter(c=>new Set((c.evidence||[]).map(e=>host(sourceById.get(e.sourceId)?.url))).size>=2).length;
  values.confidence=unique.length>=3&&multi>unique.length/2&&!limitations.length?'🟢 High: **Most selected claims have support from multiple source domains.**':unique.length&&!limitations.length?'🟡 Medium: **Evidence is limited to the retrieved sources.**':'🔴 Low: **Evidence gaps or limitations remain.**';
  values.disagreements=limitations.filter(x=>/conflict|disagree|contradic/i.test(x)).map(x=>'- '+escapeText(x)).join('\n')||'No specific disagreement was recorded in the retrieved evidence.';
  const allowed=new Set(unique.map(c=>c.id));
  const support=ids=>(Array.isArray(ids)?ids:[]).filter(id=>allowed.has(id)).map(id=>line(claimById.get(id))).filter(Boolean).join(' ');
  values.next_steps=(Array.isArray(actions)?actions:[]).slice(0,6).map(a=>{const evidence=support(a.claimIds);return evidence&&a.action?'- [ ] '+escapeText(a.action).slice(0,300)+' · Unassigned · Not set — '+evidence:'';}).filter(Boolean).join('\n')||'No evidence-based actions recorded.';
  values.risks=table(['Option','Main risk','Assumption'],(Array.isArray(risks)?risks:[]).slice(0,8).map(r=>{
   const evidence=support(r.claimIds);return evidence?[escapeText(r.option),escapeText(r.risk)+' '+evidence,escapeText(r.assumption||'Not assessed')]:null;
  }).filter(Boolean)); 
  if(!risks?.length||!values.risks.split('\n').slice(2).some(Boolean))values.risks='No supported options or risks recorded.';
  const budgetRows=[
   ['Money (R)','Not set','Not tracked','—'],['Hours','0.333 per attempt',((usage.elapsedMs||0)/3600000).toFixed(3),'Per-attempt limit'],
   ['Searches',usage.searchLimit??'Not set',usage.searches??0,usage.searchLimit==null?'—':Math.max(0,usage.searchLimit-(usage.searches||0))],
   ['Sources',usage.sourceLimit??'Not set',usage.documents??0,usage.sourceLimit==null?'—':Math.max(0,usage.sourceLimit-(usage.documents||0))],
   ['AI credits','Not set','Not tracked','—']
  ];
  values.budget=table(['Limit','Approved','Used','Remaining'],budgetRows);
  const log=unique.map(c=>{const refs=links(c);return refs.length?[escapeText(c.text),refs.join(' '),new Set((c.evidence||[]).map(e=>host(sourceById.get(e.sourceId)?.url))).size>=2?'✅ Multiple source domains':'⚠️ Single source domain']:null;}).filter(Boolean);
  values.sources=template.mode==='quick'?table(['Title','Publisher','Date','Link'],sources.filter(s=>cited.has(s.id)).map(s=>[escapeText(s.title),escapeText(s.publisher||host(s.url)),escapeText(s.published||'Not available'),'['+s.id+']('+urlForMarkdown(s.url)+')'])):table(['Claim','Sources','Status'],log);
  if(template.mode==='extended'&&template.markdown.includes('## Findings and analysis')){
   values.sources=sources.filter(s=>cited.has(s.id)).map(s=>'- **'+escapeText(s.id)+'** · ['+escapeText(s.title)+']('+urlForMarkdown(s.url)+'). '+escapeText(s.publisher||host(s.url))+'. Published '+escapeText(s.published||'date unavailable')+' · Retrieved '+escapeText(s.retrieved?.slice(0,10)||'date unavailable')+'.').join('\n');
  }
  if(!cited.size)values.sources='No verified sources cited.';
  values.questions=(questions.length?'- Still unknown: '+questions.map(escapeText).join('\n- Still unknown: '):'- No additional questions recorded.')+(limitations.length?'\n- Research limitations: '+limitations.map(escapeText).join('; '):'');
 }
 return template.markdown.replace(/\{\{([a-z0-9_]+)\}\}/g,(_,key)=>values[key]??'');
}
