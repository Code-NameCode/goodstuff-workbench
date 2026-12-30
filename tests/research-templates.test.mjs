import test from 'node:test';
import assert from 'node:assert/strict';
import {starterTemplate,validateTemplate,templateVersion,renderResearchReport} from '../server/research-templates.mjs';
import {researchBundle} from '../server/research-export.mjs';
import {styledExport} from '../server/styled-export.mjs';
import fs from 'node:fs';

test('three editable templates preserve their layout and cite actual sources',()=>{
 for(const mode of ['quick','deep','extended']){
  const template=templateVersion(starterTemplate(mode));
  assert.equal(template.mode,mode);
  const section=template.sections.find(s=>!['sources','scope','limitations','questions'].includes(s.id));
  template.markdown='{{title}}\nCUSTOM\n'+template.sections.map(s=>'{{'+s.id+'}}').join('\n');
  validateTemplate(template);
  const report=renderResearchReport(template,{title:'Test',claims:[{id:'c1',text:'A measured result',sourceId:'S1'}],
   assignments:{[section.id]:['c1','invented']},sources:[{id:'S1',url:'https://example.org/p',title:'Study',retrieved:'2026-01-01'}]});
  assert.match(report,/CUSTOM/);assert.match(report,/\[S1\]\(https:\/\/example.org\/p\)/);
  assert.doesNotMatch(report,/invented/);
 }
});
test('rejects missing, duplicate and unknown placeholders',()=>{
 const t=starterTemplate('quick');
 for(const markdown of [t.markdown.replace('{{sources}}',''),t.markdown+'{{answer}}',t.markdown+'{{unknown}}',t.markdown+'{{oops'])
  assert.throws(()=>validateTemplate({...t,markdown}));
 assert.throws(()=>validateTemplate({...t,sections:[...t.sections,t.sections[0]]}));
});
test('supplied designs render report details, evidence and honest budgets',()=>{
 const sources=[{id:'S1',title:'Study',url:'https://example.org/study',retrieved:'2026-01-01',published:'2025-12-01',publisher:'Example'}];
 const claims=[{id:'c1',text:'The measured result was 42 units.',sourceId:'S1',evidence:[{sourceId:'S1'}]}];
 const metadata={preparedFor:'Research team',author:'Analyst',date:'2026-01-02',confidentiality:'Internal'};
 const quick=renderResearchReport(starterTemplate('quick'),{title:'Results',question:'What was measured?',claims,sources,metadata,assignments:{answer:['c1'],findings:['c1']}});
 assert.match(quick,/quick-banner\.svg/);assert.match(quick,/Prepared for Research team by Analyst on 2026-01-02/);
 assert.match(quick,/What was measured\?/);assert.match(quick,/2025-12-01/);assert.match(quick,/Single|limited to the retrieved/);
 const deep=renderResearchReport(starterTemplate('deep'),{title:'Results',claims,sources,metadata,assignments:{summary:['c1'],findings:['c1']},groups:{findings:[{heading:'What was measured?',claimIds:['c1']}]},actions:[{action:'Review the result',claimIds:['c1']}]});
 assert.match(deep,/### 1\. What was measured/);assert.match(deep,/Verification log/);assert.match(deep,/Single source domain/);assert.match(deep,/- \[ \] Review the result/);
 const extended=renderResearchReport(starterTemplate('extended'),{title:'Results',claims,sources,metadata,assignments:{summary:['c1'],workstreams:['c1']},groups:{workstreams:[{heading:'Measurement',claimIds:['c1']}]},usage:{searchLimit:31,searches:5,sourceLimit:25,documents:1}});
 assert.match(extended,/Money \(R\).*Not tracked/);assert.match(extended,/Measurement/);assert.match(extended,/AI credits/);assert.match(extended,/<details>/);
});
test('enhanced research renders a readable report with grounded references',()=>{
 const template=templateVersion(starterTemplate('extended'));
 const report=renderResearchReport(template,{title:'Market assessment',question:'What changed?',
  claims:[{id:'c1',text:'Demand increased.',evidence:[{sourceId:'S1'}]}],
  sources:[{id:'S1',title:'Market study',url:'https://example.org/study',publisher:'Example',retrieved:'2026-01-01'}],
  assignments:{summary:['c1'],workstreams:['c1']},groups:{workstreams:[{heading:'Demand',claimIds:['c1']}]},
  method:'Reviewed one source.',limitations:['One source only.'],questions:['What happens next?']});
 assert.match(report,/^!\[Goodstuff Work: Enhanced Research\]\(enhanced-banner\.svg\)\n\n# Market assessment/);
 assert.match(styledExport({title:'Market assessment',content:report},'html').bytes.toString(),/data:image\/svg\+xml;base64,/);
 assert.ok(styledExport({title:'Market assessment',content:report},'md-css').bytes.includes(Buffer.from('enhanced-banner.svg')));
 assert.ok(researchBundle({id:'enhanced',mode:'extended',template,report}).includes(Buffer.from('enhanced-banner.svg')));
 for(const heading of ['Executive summary','Research objective','Findings and analysis','Methodology','Limitations','References','Open questions'])
  assert.ok(report.includes('## '+heading));
 assert.match(report,/### 1\. Demand/);
 assert.match(report,/\[Market study\]\(https:\/\/example.org\/study\)/);
 assert.match(report,/One source only/);
});
test('bundled exports contain the report and supplied assets',()=>{
 const report='Report text',bytes=researchBundle({id:'test',mode:'quick',template:starterTemplate('quick'),report});
 const entries=[];let pos=0;
 while(bytes.readUInt32LE(pos)===0x04034b50){
  const size=bytes.readUInt32LE(pos+18),nameLength=bytes.readUInt16LE(pos+26),extraLength=bytes.readUInt16LE(pos+28);
  const name=bytes.subarray(pos+30,pos+30+nameLength).toString();
  const start=pos+30+nameLength+extraLength;entries.push([name,bytes.subarray(start,start+size)]);pos=start+size;
 }
 assert.deepEqual(entries.map(([name])=>name),['research-test.md','quick-banner.svg','quick-logo.svg']);
 assert.equal(entries[0][1].toString(),report);
 assert.deepEqual(entries[1][1],fs.readFileSync(new URL('../public/research-templates/quick-banner.svg',import.meta.url)));
 assert.equal(bytes.readUInt32LE(pos),0x02014b50);
});
