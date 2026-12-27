import {promptLinks} from './link-utils.mjs';

// Only handle a standalone request to capture a webpage. Leave other tasks to the agent.
export function captureTarget(prompt,messages=[]){
 const links=promptLinks(prompt);
 const normalized=prompt.trim().replace(/^please\s+/i,'').replace(/[.!?]+$/,'');
 const plain=normalized.replace(/https?:\/\/\S+|(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}(?:\/\S*)?/gi,'URL');
 if(!/^(?:get|take|capture|make|show)(?: me)? (?:a )?screenshot(?: of (?:the page|this page|the website|this website|the site|this site|URL))?$/i.test(plain))return null;
 if(links.length)return links.length===1?{url:links[0]}:{error:'Please specify which URL to capture.'};
 for(const message of [...messages].reverse()){
  if(message.role!=='user')continue;
  const previous=promptLinks(message.text||'');
  if(previous.length)return previous.length===1?{url:previous[0]}:{error:'The previous message contains multiple links. Please specify which one to capture.'};
 }
 return {error:'Please send the URL of the page you want to capture.'};
}
