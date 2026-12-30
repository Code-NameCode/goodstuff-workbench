import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {marked,Renderer} from 'marked';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=fs.readFileSync(path.join(root,'readdoc.md'),'utf8');
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const slug=value=>value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g,'').trim().replace(/\s+/g,'-')||'section';
const headings=[],used=new Set(),renderer=new Renderer();
renderer.heading=function(token){
 const base=slug(token.text);let id=base,n=1;
 while(used.has(id))id=base+'-'+(++n);
 used.add(id);headings.push({id,title:token.text,level:token.depth});
 return `<h${token.depth} id="${id}">${this.parser.parseInline(token.tokens)}<a class="anchor" href="#${id}" aria-label="Link to this heading">#</a></h${token.depth}>\n`;
};
// Keep source HTML inert. Generated inventory comments do not need rendering.
renderer.html=({text})=>/^\s*<!--[^]*?-->\s*$/.test(text)?'':escape(text);
renderer.table=function(token){return '<div class="table-wrap" tabindex="0" aria-label="Scrollable table"><table>'+
  '<thead>'+this.tablerow({header:true,text:'',tokens:token.header})+'</thead><tbody>'+
  token.rows.map(row=>this.tablerow({header:false,text:'',tokens:row})).join('')+'</tbody></table></div>\n';};
renderer.tablerow=function({header,tokens}){return '<tr>'+tokens.map(cell=>`<${header?'th':'td'}${header?' scope="col"':''}>${this.parser.parseInline(cell.tokens)}</${header?'th':'td'}>`).join('')+'</tr>';};
renderer.code=function({text,lang}){
 const label=(lang||'text').split(/\s/)[0];
 return `<div class="code-block"><div class="code-label">${escape(label)}</div><pre><code>${escape(text)}</code></pre></div>\n`;
};
const content=marked.parse(source,{renderer,gfm:true});
const sections=headings.filter(h=>h.level===2);
const toc=sections.map(h=>`<li><a href="#${h.id}">${escape(h.title)}</a></li>`).join('');
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="Goodstuff Work technical reference, architecture, features and operations.">
<title>Goodstuff Work · Technical reference</title>
<style>
:root{color-scheme:dark;--bg:#10131b;--panel:#181d28;--ink:#e8edf7;--muted:#aab6ca;--line:#30394b;--accent:#83ddc6;--link:#9dc7ff;--code:#0c1018}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:80px}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 system-ui,-apple-system,Segoe UI,sans-serif}a{color:var(--link)}a:hover{text-decoration:underline}button,input{font:inherit}button{cursor:pointer;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:.45rem .8rem}button:focus-visible,a:focus-visible,input:focus-visible,.table-wrap:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
header{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:1rem;padding:12px 24px;background:var(--bg);border-bottom:1px solid var(--line)}.brand{font-weight:750;color:var(--ink);text-decoration:none;white-space:nowrap}.mark{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--accent);color:#10261f;margin-right:8px}.badge{font-size:.75rem;color:var(--accent);letter-spacing:.1em;text-transform:uppercase}.actions{margin-left:auto;display:flex;gap:8px;align-items:center}input{width:min(25vw,260px);padding:.45rem .7rem;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:8px}
.layout{max-width:1600px;margin:auto;display:grid;grid-template-columns:270px minmax(0,1fr);gap:36px;padding:32px 28px 80px}aside{position:sticky;top:85px;align-self:start;max-height:calc(100vh - 100px);overflow:auto;border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:18px}aside strong{font-size:.8rem;text-transform:uppercase;letter-spacing:.1em;color:var(--muted)}aside ul{padding:0;list-style:none;margin:.75rem 0}aside a{display:block;color:var(--ink);text-decoration:none;padding:.45rem .5rem;border-radius:6px;font-size:.92rem}aside a:hover,aside a.active{background:var(--bg);color:var(--accent)}main{min-width:0;max-width:1100px}h1,h2,h3,h4{line-height:1.25;scroll-margin-top:80px;letter-spacing:-.025em}h1{font-size:clamp(2rem,4vw,3.5rem);margin:0 0 1.2rem}h2{font-size:clamp(1.55rem,2.5vw,2.25rem);margin:3rem 0 1rem;padding-top:1.6rem;border-top:1px solid var(--line)}h3{font-size:1.35rem;color:var(--accent);margin:2rem 0 .7rem}h4{font-size:1.1rem}p,li{overflow-wrap:anywhere}p{margin:.75rem 0 1rem}.anchor{opacity:0;text-decoration:none;font-size:.8em;margin-left:.4em}h1:hover .anchor,h2:hover .anchor,h3:hover .anchor,.anchor:focus{opacity:1}.table-wrap,.code-block{border:1px solid var(--line);border-radius:12px;overflow:auto;margin:1rem 0 1.6rem;background:var(--panel)}table{width:100%;border-collapse:collapse;font-size:.9rem;text-align:left}th,td{padding:.65rem .8rem;vertical-align:top;border-bottom:1px solid var(--line);min-width:100px}th{background:var(--code);color:var(--accent);font-weight:650}tr:last-child td{border-bottom:0}tbody tr:hover{background:var(--bg)}code,pre{font-family:ui-monospace,SFMono-Regular,Consolas,monospace} :not(pre)>code{font-size:.88em;color:var(--accent);background:var(--panel);padding:.12em .3em;border-radius:4px}.code-block{background:var(--code)}.code-label{padding:.35rem .9rem;color:var(--muted);border-bottom:1px solid var(--line);font-size:.75rem;text-transform:uppercase;letter-spacing:.08em}pre{margin:0;padding:1rem;overflow:auto;font-size:.88rem;line-height:1.55}blockquote{margin:1rem 0;border-left:3px solid var(--accent);padding:.2rem 1rem;background:var(--panel)}.search-status{color:var(--muted);font-size:.85rem}.hit{background:#ffe083;color:#19150b}.mobile-menu{display:none}
@media(max-width:850px){.layout{display:block;padding:20px 16px 60px}aside{display:none;position:fixed;top:64px;left:12px;right:12px;z-index:3;max-height:70vh}aside.open{display:block}.mobile-menu{display:block}header{padding:10px 12px;gap:7px}.badge{display:none}input{width:25vw;min-width:75px}.brand{font-size:.9rem}.mark{display:none}}
@media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#f7f8fc;--panel:#fff;--ink:#1e293b;--muted:#526176;--line:#d5dce8;--accent:#087b65;--link:#245db0;--code:#eef2f8}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media print{header,aside,.anchor,.search-status{display:none!important}.layout{display:block;padding:0}body{background:white;color:black;font-size:10pt}.table-wrap,.code-block{overflow:visible;break-inside:auto}pre{white-space:pre-wrap}h2,h3{break-after:avoid}th,td{min-width:0}}
</style></head><body>
<header><button class="mobile-menu" id="menu" aria-expanded="false" aria-controls="sidebar">Sections</button><a class="brand" href="#top"><span class="mark">G</span>Goodstuff Work</a><span class="badge">Technical reference</span><div class="actions"><input id="find" type="search" placeholder="Find in page" aria-label="Find in document"><button id="next" type="button">Next</button></div></header>
<div class="layout" id="top"><aside id="sidebar"><strong>Contents</strong><ul>${toc}</ul><button id="print" type="button">Print reference</button></aside><main id="content">${content}</main></div>
<script>
const menu=document.getElementById('menu'),side=document.getElementById('sidebar');
menu.addEventListener('click',()=>{const open=side.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
side.addEventListener('click',e=>{if(e.target.closest('a')){side.classList.remove('open');menu.setAttribute('aria-expanded','false');}});
document.getElementById('print').onclick=()=>window.print();
const field=document.getElementById('find');let index=0;
function findNext(reset=false){const q=field.value.trim();if(!q)return;if(reset)index=0;
 if(window.find){if(reset){const selection=window.getSelection();selection.removeAllRanges();const range=document.createRange();range.selectNodeContents(document.getElementById('content'));range.collapse(true);selection.addRange(range);}if(!window.find(q,false,false,true,false,false,false))index=0;else index++;}}
document.getElementById('next').onclick=()=>findNext();field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();findNext();}});
field.addEventListener('input',()=>{index=0;});
const links=[...side.querySelectorAll('a')];if('IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting)for(const link of links)link.classList.toggle('active',link.hash==='#'+entry.target.id);},{rootMargin:'-80px 0px -65% 0px'});for(const h of document.querySelectorAll('main h2'))observer.observe(h);}
</script></body></html>`;
fs.writeFileSync(path.join(root,'doc.html'),html);
console.log(`Wrote doc.html with ${sections.length} sections and ${headings.length} headings.`);
