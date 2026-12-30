import React,{useEffect,useState} from 'react';
import {CalendarClock,Plus} from 'lucide-react';
import {dailyAutomationSuggestions,localDayNumber} from './automation-suggestions.mjs';

export default function DailyAutomationIdeas({state,projectId,onChoose}){
 const [day,setDay]=useState(()=>localDayNumber());
 useEffect(()=>{
  const timer=setInterval(()=>setDay(localDayNumber()),60000);
  return ()=>clearInterval(timer);
 },[]);
 const ideas=dailyAutomationSuggestions(state,new Date(),projectId);
 return <section className="daily-automation-ideas" aria-label="Daily automation suggestions">
  <div className="section-heading"><h2>Suggested automations</h2><span className="sub">Refreshes daily</span></div>
  <p className="sub">Suggestions use project details and recent session titles. Choose Set up to review the task and schedule.</p>
  <div className="automation-ideas-grid">{ideas.map(idea=>{
   const project=state.projects.find(p=>p.id===idea.projectId);
   return <article className="automation-idea" key={idea.id}>
    <div className="automation-idea-title"><CalendarClock size={17}/><b>{idea.title}</b></div>
    <p>{idea.prompt}</p>
    {project&&<small>{project.name}</small>}
    <button type="button" className="secondary" disabled={!project} onClick={()=>onChoose(idea)}><Plus size={14}/> Set up</button>
   </article>;
  })}</div>
  {!state.projects.length&&<p className="sub">Create a project to schedule a suggested task.</p>}
 </section>;
}
