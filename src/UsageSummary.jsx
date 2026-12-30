import React from 'react';

export default function UsageSummary({sessions,projects}){
 const groups=new Map();
 for(const session of sessions||[]){
  for(const message of session.messages||[]){
   if(!message.usage)continue;
   const key=JSON.stringify([session.projectId,session.model]);
   const row=groups.get(key)||{project:projects.find(p=>p.id===session.projectId)?.name||'General chat',model:session.model||'Default model',input:0,output:0,cost:0};
   row.input+=message.usage.input||0;row.output+=message.usage.output||0;row.cost+=message.usage.reportedCost||0;groups.set(key,row);
  }
 }
 return <section><h2>Model usage</h2><p className="sub">Recorded Pi usage from saved conversations. Other agents and earlier runs may have no usage data.</p>
  {groups.size?<div className="rows">{[...groups.values()].map(row=><div className="row" key={row.project+row.model}>
   <b>{row.project} · {row.model}</b><span>{row.input.toLocaleString()} input tokens · {row.output.toLocaleString()} output tokens</span>
   <small>{row.cost?'Reported cost $'+row.cost.toFixed(4):'Cost unavailable'}</small>
  </div>)}</div>:<p>No recorded usage yet.</p>}
 </section>;
}
