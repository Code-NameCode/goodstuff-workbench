export function promptLinks(prompt){
 const normalized=prompt.replace(/\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/gi,' $1 ');
 const matches=normalized.match(/https?:\/\/[^\s<>"`]+|(?<![\w@./:-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(?::\d+)?(?:[/?#][^\s<>"`]*)?/gi)||[];
 return [...new Set(matches.filter(raw=>/^https?:\/\//i.test(raw)||!/\.(?:jsx?|tsx?|mjs|cjs|html?|css|json|md|txt|pdf|png|jpe?g|svg|zip|py|exe)(?:$|[)\],])/i.test(raw)).map(raw=>{
  let url=raw.replace(/[.,;:!?}]+$/,'');
  while(url.endsWith(')')&&(url.match(/\)/g)||[]).length>(url.match(/\(/g)||[]).length)url=url.slice(0,-1);
  while(url.endsWith(']')&&(url.match(/\]/g)||[]).length>(url.match(/\[/g)||[]).length)url=url.slice(0,-1);
  return /^https?:\/\//i.test(url)?url:'https://'+url;
 }))].slice(0,8);
}
