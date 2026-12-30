// Suggestions remain local and use project names, descriptions and session titles.
const ideas=[
 ['project-digest','Prepare a project progress digest','Summarize recent documented progress, open decisions and the next three actions. Cite the project files or notes you used.','project|progress|weekly|status|meeting|milestone'],
 ['research-follow-up','Follow up on research gaps','Review research notes available in this project. List unanswered questions and identify sources worth checking. Flag any missing notes.','research|sources|report|evidence|findings'],
 ['decision-log','Summarize decisions and next steps','Summarize decisions recorded in project notes and list open questions with suggested owners for review.','decision|roadmap|meeting|planning|handoff'],
 ['release-readiness','Prepare a release readiness review','Summarize build, test, documentation and rollout readiness from the available evidence. Identify gaps for review.','release|deployment|rollout|version|ship'],
 ['test-review','Review failing tests','Review recent test failures and summarize likely causes and recommended fixes. Do not modify files.','test|spec|failure|failing|bug'],
 ['test-gaps','Find test coverage gaps','Inspect the project for important untested behavior and suggest focused tests. Do not modify files.','test|coverage|feature'],
 ['build-check','Check build health','Review the current build configuration and report build issues and suggested improvements.','build|compile|deploy|release'],
 ['release-notes','Draft release notes','Review recent changes and draft concise release notes for review. Do not publish anything.','release|version|changelog|deploy'],
 ['pr-review','Review recent changes','Review recent changes for bugs and regressions. Summarize findings with file references.','git|pull request|review|commit|push'],
 ['branch-summary','Summarize branch activity','Summarize recent branch changes and highlight outstanding work. Do not push or commit.','git|branch|commit|github|push'],
 ['docs-review','Check documentation freshness','Compare documentation with recent code changes and list pages that may need updating.','docs|readme|documentation|guide'],
 ['docs-draft','Draft documentation updates','Identify recent user-facing changes and draft documentation updates for review.','docs|readme|documentation|feature'],
 ['error-review','Summarize recurring errors','Review available project logs and summarize recurring errors with suggested next steps.','error|bug|crash|failure|debug'],
 ['dependency-review','Review dependencies','Inspect dependency manifests and identify maintenance risks worth reviewing. Do not upgrade packages.','dependency|dependencies|package|upgrade|security'],
 ['security-review','Review security-sensitive changes','Review recent changes for credential handling and input validation issues. Report findings for review.','security|auth|credential|permission|token'],
 ['task-summary','Summarize outstanding work','Review project notes and recent changes, then summarize open tasks and suggested priorities.','task|plan|todo|project|workflow'],
 ['performance-review','Review performance hotspots','Inspect recently changed code for likely performance bottlenecks and suggest measurements.','performance|slow|speed|latency|optim'],
 ['accessibility-review','Review interface accessibility','Review recent interface changes for keyboard access, labels and contrast. Report findings.','ui|interface|mobile|accessibility|design'],
 ['config-review','Check configuration consistency','Review project configuration for inconsistent settings and report recommended changes.','config|settings|provider|environment'],
 ['file-summary','Summarize recent files','Summarize recently changed project files and flag areas needing follow-up.','file|folder|workspace|artifact'],
 ['test-flakes','Identify flaky tests','Review test history and available logs for signs of flaky tests. Suggest ways to investigate.','test|spec|flaky|failure'],
 ['build-drift','Check build configuration drift','Compare build configuration across environments and report inconsistencies.','build|deploy|config|environment'],
 ['change-risk','Assess change risk','Review recent changes and identify areas most likely to regress. Include supporting file references.','git|review|commit|feature'],
 ['issue-triage','Triage open work','Review available project issue notes and summarize priorities and next steps.','issue|bug|task|plan'],
 ['docs-links','Review documentation links','Inspect project documentation for broken or outdated internal links and report findings.','docs|readme|documentation|link'],
 ['api-review','Review API changes','Review recent API changes for compatibility risks and document findings.','api|provider|integration|change'],
 ['dependency-drift','Check dependency changes','Summarize recent dependency manifest changes and flag potential compatibility risks.','dependency|package|upgrade|build'],
 ['auth-review','Review access controls','Inspect recent access-control changes and report potential issues for review.','auth|security|permission|credential'],
 ['ui-regression','Review UI regressions','Review recent interface changes for layout and interaction regressions. Report findings.','ui|mobile|interface|design'],
 ['performance-trends','Summarize performance changes','Review available performance measurements and summarize notable changes.','performance|slow|latency|optim'],
 ['release-checklist','Prepare a release checklist','Review recent changes and draft a release checklist for approval. Do not publish.','release|deploy|version|build'],
 ['workspace-audit','Summarize workspace changes','Review the working tree and summarize pending changes and untracked files. Do not modify files.','workspace|file|git|project'],
];

export function localDayNumber(date=new Date()){
 return Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000);
}

function category(id){
 if(/^(test|build|release)/.test(id))return 'delivery';
 if(/^(docs|research|decision)/.test(id))return 'documentation';
 if(/^(project|task|file|branch|workspace|issue)/.test(id))return 'progress';
 return 'review';
}

export function dailyAutomationSuggestions({projects=[],sessions=[]}={},date=new Date(),preferredProjectId){
 const day=localDayNumber(date);
 const recent=[...sessions].sort((a,b)=>String(b.updated||b.created||'').localeCompare(String(a.updated||a.created||''))).slice(0,40);
 const ranked=ideas.map(([id,title,prompt,pattern])=>{
  const match=new RegExp(pattern,'i');
  const projectsRanked=projects.filter(project=>project.kind!=='self').map(project=>{
   const activity=recent.filter(s=>s.projectId===project.id);
   const score=(match.test([project.name,project.description].join(' '))?3:0)
    +activity.reduce((n,s,i)=>n+(match.test(s.title||'')?Math.max(1,8-i):0),0);
   return {id:project.id,score,activity:activity.length,preferred:project.id===preferredProjectId};
  }).sort((a,b)=>b.score-a.score||Number(b.preferred)-Number(a.preferred)||b.activity-a.activity);
  const best=projectsRanked[0];
  return {id,title,prompt,projectId:best?.id,score:best?.score||0,activity:best?.activity||0};
 }).sort((a,b)=>b.score-a.score||b.activity-a.activity||a.id.localeCompare(b.id));
 const selected=ranked[0]?.score>0?[ranked[0]]:[];
 for(const group of ['progress','documentation','delivery','review']){
  if(selected.some(idea=>category(idea.id)===group))continue;
  const pool=ranked.filter(idea=>category(idea.id)===group);
  const offset=['progress','documentation','delivery','review'].indexOf(group);
  const index=((day+offset)%pool.length+pool.length)%pool.length;
  selected.push(pool[index]);
 }
 return selected;
}
