import React,{useEffect,useMemo,useState} from 'react';
import DOMPurify from 'dompurify';
import {marked} from 'marked';
import 'github-markdown-css/github-markdown-dark.css';
import './github-readme-light.css';

const alerts={
 NOTE:'Note',TIP:'Tip',IMPORTANT:'Important',WARNING:'Warning',CAUTION:'Caution'
};
const imagePath=/\.(?:png|jpe?g|webp|gif|svg)$/i;

function resolveRelative(file,href){
 if(!href||href.startsWith('#')||/^[a-z][a-z\d+.-]*:|^\/\//i.test(href))return null;
 try{
  const origin='https://workbench.invalid';
  const base=file.split('/').map(encodeURIComponent).join('/');
  const url=new URL(href,origin+'/'+base);
  return {path:decodeURIComponent(url.pathname.slice(1)),hash:url.hash};
 }catch{return null;}
}

function renderMarkdown(text,file,projectId){
 const sanitized=DOMPurify.sanitize(marked.parse(text || '',{gfm:true}),{
  RETURN_DOM_FRAGMENT:true,
  FORBID_TAGS:['style','iframe','form','script','svg','video','audio','object','embed','button'],
  FORBID_ATTR:['style','autofocus','srcset','ping']
 });
 const anchors=new Set(),outline=[];
 for(const heading of sanitized.querySelectorAll('h1,h2,h3,h4,h5,h6')){
  const label=heading.textContent.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s/g,'-');
  let id=label;
  for(let count=1;anchors.has(id);count++)id=label+'-'+count;
  anchors.add(id);heading.id=id;
  if(id)outline.push({id,label:heading.textContent,level:Number(heading.tagName.slice(1))});
 }
 for(const quote of sanitized.querySelectorAll('blockquote')){
  const first=quote.firstElementChild;
  const match=first?.firstChild?.nodeValue?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/);
  if(!match)continue;
  first.firstChild.nodeValue=first.firstChild.nodeValue.slice(match[0].length);
  const alert=document.createElement('div');
  alert.className='markdown-alert markdown-alert-'+match[1].toLowerCase();
  const title=document.createElement('p');
  title.className='markdown-alert-title';
  title.textContent=alerts[match[1]];
  alert.append(title,...quote.childNodes);
  quote.replaceWith(alert);
 }
 for(const input of sanitized.querySelectorAll('input')){
  if(input.type==='checkbox')input.disabled=true;else input.remove();
 }
 for(const image of sanitized.querySelectorAll('img')){
  const source=image.getAttribute('src')||'';
  const resolved=resolveRelative(file,source);
  if(projectId&&resolved&&imagePath.test(resolved.path)){
   image.src='/api/image?'+new URLSearchParams({project:projectId,path:resolved.path});
  }else if(!/^https:\/\//i.test(source)&&!/^data:image\/(png|jpeg|gif|webp);base64,/i.test(source)){
   image.removeAttribute('src');
  }
  image.loading='lazy';
  image.referrerPolicy='no-referrer';
 }
 for(const link of sanitized.querySelectorAll('a[href]')){
  const href=link.getAttribute('href');
  const resolved=resolveRelative(file,href);
  if(resolved||href.startsWith('#')){
   link.setAttribute('href','#');
   link.dataset.markdownLink=href;
  }else if(/^https?:\/\//i.test(href)){
   link.target='_blank';
   link.rel='noopener noreferrer';
  }else link.removeAttribute('href');
 }
 const container=document.createElement('div');
 container.append(sanitized);
 return {html:container.innerHTML,outline};
}

export default function MarkdownPreview({file,content,projectId,onOpen,github=false,theme='dark'}){
 const {html,outline}=useMemo(()=>renderMarkdown(content,file,projectId),[content,file,projectId]);
 const [article,setArticle]=useState(null);
 useEffect(()=>{if(article)article.scrollTop=0;},[article,file]);
 function follow(event){
  const link=event.target.closest('[data-markdown-link]');
  if(!link)return;
  event.preventDefault();
  const href=link.dataset.markdownLink;
  if(href.startsWith('#')){
   try{article.querySelector('#'+CSS.escape(decodeURIComponent(href.slice(1))))?.scrollIntoView({block:'start'});}catch{}
   return;
  }
  const target=resolveRelative(file,href);
  if(target?.path)onOpen?.(target.path);
 }
 return <>
  {github&&outline.length>1&&<details className="readme-outline" onClick={follow}><summary>Outline</summary><ul>{outline.map(({id,label,level})=><li key={id} className={'readme-level-'+level}><a href={'#'+id} data-markdown-link={'#'+encodeURIComponent(id)}>{label}</a></li>)}</ul></details>}
  <article ref={setArticle} className={'markdown-body '+(github?'github-project-readme github-readme-'+theme:'repository-markdown')} aria-label={file} onClick={follow} dangerouslySetInnerHTML={{__html:html}}/>
 </>;
}
