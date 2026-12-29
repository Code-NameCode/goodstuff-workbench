import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {marked, Renderer} from 'marked';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.dirname(here), out=path.join(here,'dist');
const mermaid=path.join(here,'vendor');
const source=fs.readFileSync(path.join(root,'readdoc.md'),'utf8');
const sections=source.split(/(?=^## \d+\. )/m).slice(1).map(part=>{
  const match=/^## (\d+)\. ([^\n]+)/.exec(part);
  return {number:Number(match[1]),title:match[2],markdown:part,headings:[]};
});
if(sections.length!==8)throw Error('Expected eight numbered sections');
const href=n=>n===1?'index.html':'section-'+n+'.html';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const slug=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g,'').trim().replace(/\s+/g,'-');
for(const section of sections){
  const renderer=new Renderer(), used=new Set();
  renderer.heading=function(token){
    const title=token.text;
    let id=slug(title)||'heading', suffix=1;
    const base=id;
    while(used.has(id))id=base+'-'+(++suffix);
    used.add(id);
    section.headings.push({id,title,level:token.depth});
    return '<h'+token.depth+' id="'+id+'">'+this.parser.parseInline(token.tokens)+'</h'+token.depth+'>\n';
  };
  section.html=marked.parse(section.markdown,{renderer,gfm:true});
}
function navigation(current){
  return sections.map(s=>'<details '+(s.number===current?'open':'')+'><summary><a '+(s.number===current?'aria-current="page"':'')+' href="'+href(s.number)+'">'+s.number+'. '+esc(s.title)+'</a></summary><ul>'+
    s.headings.filter(h=>h.level===3).map(h=>'<li><a href="'+href(s.number)+'#'+h.id+'">'+esc(h.title)+'</a></li>').join('')+'</ul></details>').join('');
}
const index=[];
for(const s of sections){
  const chunks=s.markdown.split(/(?=^### )/m);
  let headingIndex=0;
  for(const chunk of chunks){
    const count=(chunk.match(/^#{2,6} /gm)||[]).length;
    const heading=s.headings[headingIndex];
    headingIndex+=count;
    const plain=marked.parse(chunk).replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
    if(heading)index.push({title:heading.title,section:s.title,url:href(s.number)+'#'+heading.id,text:plain});
  }
  let row=0;
  s.html=s.html.replace(/<tr>([\s\S]*?)<\/tr>/g,(full,body)=>{
    if(!body.includes('<td'))return full;
    const id='table-row-'+(++row);
    const plain=body.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
    const first=/<td[^>]*>([\s\S]*?)<\/td>/.exec(body)?.[1].replace(/<[^>]+>/g,'').trim();
    if(first)index.push({title:first,section:s.title,url:href(s.number)+'#'+id,text:plain});
    return '<tr id="'+id+'">'+body+'</tr>';
  });
}
fs.mkdirSync(out,{recursive:true});
for(const s of sections){
  const toc=s.headings.filter(h=>h.level>=3).map(h=>'<li><a href="#'+h.id+'" data-heading="'+h.id+'">'+esc(h.title)+'</a></li>').join('');
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(s.title)+' · Goodstuff Work</title><link rel="stylesheet" href="site.css"><script defer src="site.js"></script></head><body>'+
    '<a class="skip" href="#content">Skip to content</a><header><button id="menu" aria-expanded="false" aria-controls="sidebar">☰ <span>Sections</span></button><a class="brand" href="index.html">Goodstuff Work <small>Docs</small></a><nav aria-label="Breadcrumb">Documentation / '+esc(s.title)+'</nav><button id="search-open">Search <kbd>Ctrl K</kbd></button></header>'+
    '<div class="layout"><aside id="sidebar" aria-label="Documentation sections">'+navigation(s.number)+'<p><a href="readdoc.md" download>Download Markdown</a></p></aside>'+
    '<main id="content"><details class="mobile-toc"><summary>On this page</summary><ul>'+toc+'</ul></details>'+s.html+'<nav class="pager" aria-label="Section navigation">'+(s.number>1?'<a href="'+href(s.number-1)+'">← Previous</a>':'<span></span>')+(s.number<8?'<a href="'+href(s.number+1)+'">Next →</a>':'')+'</nav></main>'+
    '<aside class="toc" aria-label="On this page"><strong>On this page</strong><ul>'+toc+'</ul></aside></div>'+
    '<dialog id="search-dialog" aria-labelledby="search-label"><form method="dialog"><button class="close" aria-label="Close search">×</button></form><label id="search-label" for="search-input">Search documentation</label><input id="search-input" type="search" autocomplete="off" placeholder="Search sections and references"><p id="search-status" role="status"></p><ul id="search-results"></ul></dialog></body></html>';
  fs.writeFileSync(path.join(out,href(s.number)),html);
}
for(const file of ['site.css','site.js'])fs.copyFileSync(path.join(here,file),path.join(out,file));
fs.copyFileSync(path.join(mermaid,'mermaid-11.17.2.min.js'),path.join(out,'mermaid.min.js'));
fs.copyFileSync(path.join(mermaid,'mermaid-LICENSE.txt'),path.join(out,'mermaid-LICENSE.txt'));
fs.copyFileSync(path.join(root,'readdoc.md'),path.join(out,'readdoc.md'));
// A local script works with file:// as well as static HTTP hosting.
fs.writeFileSync(path.join(out,'search-index.js'),'window.DOC_INDEX='+JSON.stringify(index).replaceAll('<','\\u003c')+';');
for(const s of sections){
  const file=path.join(out,href(s.number));
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('<script defer src="site.js">','<script defer src="search-index.js"></script><script defer src="mermaid.min.js"></script><script defer src="site.js">'));
}
console.log('Built '+sections.length+' pages and '+index.length+' search entries in '+out);
