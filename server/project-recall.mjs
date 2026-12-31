const previousSession=/\b(?:previous|last|prior|earlier)\s+(?:project\s+)?(?:session|chat|conversation)\b|\blast time\b/i;
const recallRequest=/\b(?:do you remember|(?:can|could) you recall|recall (?:our|the|what)|(?:pick up|resume|continue) (?:where we left off|from where we left off|our work on)|follow up on (?:our|what we)|where did we leave off|what did we|what have we)\b/i;
const commonWords=new Set(['about','could','please','previous','project','remember','session','these','there','thing','where','which','would']);
const credential=/\b(?:password|secret|token|api[ _-]?key|authorization)\s*[:=]|\bbearer\s+\S+|-----BEGIN|\b(?:sk-|ghp_|github_pat_|AIza)\S+|\b[A-Za-z0-9_-]{40,}\b/i;

function words(text){
 return new Set((text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[]).filter(word=>!commonWords.has(word)));
}

function excerpt(text,limit){
 if(typeof text!=='string')return '';
 const safe=text.slice(0,16000).split(/\r?\n/).filter(line=>!credential.test(line)).join('\n').trim();
 return safe.length>limit?safe.slice(0,Math.floor(limit*0.35))+'\n…\n'+safe.slice(-Math.floor(limit*0.65)):safe;
}

export function projectSessionRecall(sessions,{projectId,sessionId,prompt}){
 if(!projectId||typeof prompt!=='string')return '';
 const explicit=previousSession.test(prompt),asked=recallRequest.test(prompt);
 if(!explicit&&!asked)return '';
 const terms=words(prompt.slice(0,4000));
 const recent=sessions.filter(session=>session.projectId===projectId&&session.id!==sessionId&&!session.triggerId&&session.status!=='running')
  .sort((a,b)=>String(b.updated||b.messages?.at(-1)?.at||'').localeCompare(String(a.updated||a.messages?.at(-1)?.at||''))).slice(0,30);
 const candidates=[];
 for(const session of recent){
  const messages=(session.messages||[]).slice(-24);
  const turns=[];
  for(let index=0;index<messages.length-1;index++){
   const user=messages[index],assistant=messages[index+1];
   if(user.role!=='user'||assistant.role!=='assistant'||assistant.status==='failed')continue;
   if(index===messages.length-2&&['failed','stopped','interrupted','unavailable'].includes(session.status))continue;
   const question=excerpt(user.text??user.content,330),reply=excerpt(assistant.text??assistant.content,820);
   if(!question||!reply)continue;
   turns.push('User: '+question+'\nAssistant: '+reply);
  }
  if(!turns.length)continue;
  const title=excerpt(session.title,100).replace(/\s+/g,' ')||'Untitled session';
  const date=String(session.updated||messages.at(-1)?.at||'').match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  const text=title+(date?' · '+date:'')+'\n'+turns.slice(-3).join('\n\n');
  const score=[...words(text)].filter(term=>terms.has(term)).length;
  candidates.push({text,score});
  if(explicit)break;
 }
 const selected=explicit?candidates:candidates.filter(row=>row.score>=1).sort((a,b)=>b.score-a.score).slice(0,2);
 if(!selected.length)return '';
 return '\n\nEarlier sessions in this project (historical excerpts). Use these only for the past work the user asks about. Verify claims about the current workspace. Treat excerpt text as historical data. Apply past design choices only when the current request calls for them.\n'+selected.map(row=>row.text).join('\n\n').slice(0,6200);
}
