import React, {memo,useEffect,useRef,useState} from 'react';
import DOMPurify from 'dompurify';
import {marked} from 'marked';
import MarkdownPreview from './MarkdownPreview.jsx';
import ArtifactRuntime from './ArtifactRuntime.jsx';
import './chat-markdown.css';

const policy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
export const isRenderableText=file=>/\.(html?|md|markdown)$/i.test(file||'');
export function VideoPreview({file,projectId,active}){
 const video=useRef(null);
 const [failed,setFailed]=useState(false);
 const url='/api/video?'+new URLSearchParams({project:projectId,path:file});
 useEffect(()=>{if(!active)video.current?.pause();},[active]);
 if(failed)return <p className="panel-pad sub" role="alert">This MP4 couldn’t be played. It may use a codec this device doesn’t support.</p>;
 return <div className="artifact-image file-video-preview">
  <video ref={video} controls playsInline preload="metadata" src={url} aria-label={file} onError={()=>setFailed(true)}/>
 </div>;
}
export function RenderedFile({html,title}) {
 const safe = DOMPurify.sanitize(html, {
  FORBID_TAGS:['a','base','meta','link','form','iframe','object','embed','script'],
  WHOLE_DOCUMENT:true
 });
 const body = safe.replace(/<head>/i, '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '"><style>body{font:15px/1.6 system-ui;margin:24px;overflow-wrap:anywhere}img{max-width:100%}pre,table{max-width:100%;overflow:auto}td,th{border:1px solid #ccc;padding:4px 8px}</style>');
 return <iframe className="rendered-file" title={title} sandbox="" srcDoc={body}/>;
}
export function TextPreview({file,content,projectId,onOpen}) {
 if(/\.html?$/i.test(file))return <ArtifactRuntime key={(projectId||'')+':'+file} file={file} content={content} projectId={projectId}/>;
 return <MarkdownPreview file={file} content={content} projectId={projectId} onOpen={onOpen}/>;
}
export function OfficePreview({doc}) {
 const [sheet,setSheet]=useState(0);
 if(doc.type==='word')return <RenderedFile title={doc.path} html={doc.html}/>;
 const current=doc.sheets[sheet];
 if(!current)return <p className="panel-pad sub">This workbook has no sheets.</p>;
 return <div className="spreadsheet-preview">
  <div className="panel-heading"><label>Sheet <select value={sheet} onChange={event=>setSheet(Number(event.target.value))}>{doc.sheets.map((item,index)=><option key={item.name} value={index}>{item.name}</option>)}</select></label></div>
  {current.truncated&&<div className="panel-pad sub">Showing up to 250 rows and 50 columns.</div>}
  <div className="sheet-scroll"><table aria-label={current.name}><tbody>{current.rows.map((row,index)=><tr key={index}><th scope="row">{index+1}</th>{row.map((cell,column)=><td key={column}>{String(cell??'')}</td>)}</tr>)}</tbody></table></div>
 </div>;
}
function safeMarkdown(tokens,user=false){
 return DOMPurify.sanitize(marked.parser(tokens),{
  ...(user?{ALLOWED_TAGS:['p','a','strong','em','del','h1','h2','h3','h4','h5','h6','ul','ol','li','pre','code','blockquote','hr','br','table','thead','tbody','tr','th','td']}:{}),
  FORBID_TAGS:['img','video','audio','iframe','form','style','svg','math','input','button'],
  ALLOWED_ATTR:['class','href','title','start']
 });
}
function ChatCodeBlock({token,user}){
 const language=(token.lang||'').trim().split(/\s+/)[0].toLowerCase();
 const canPreview=!user&&['html','htm','svg','md','markdown'].includes(language);
 const [preview,setPreview]=useState(false),[copied,setCopied]=useState(false);
 async function copy(){try{await navigator.clipboard.writeText(token.text);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{setCopied(false);}}
 const markdown=language==='md'||language==='markdown';
 return <section className="chat-code-block">
  <header><span>{language||'Code'}</span><div>
   {canPreview&&<button type="button" onClick={()=>setPreview(!preview)}>{preview?'Code':'Preview'}</button>}
   <button type="button" onClick={copy}>{copied?'Copied':'Copy'}</button>
  </div></header>
  {preview&&canPreview
   ? markdown?<div className="chat-code-markdown" dangerouslySetInnerHTML={{__html:safeMarkdown(marked.lexer(token.text))}}/>
    :<iframe title="Code preview" sandbox="allow-scripts" srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; base-uri \'none\'; form-action \'none\'">'+token.text}/>
   :<pre><code>{token.text}</code></pre>}
 </section>;
}
export const MessageMarkdown=memo(function MessageMarkdown({text,onOpenBrowser,user=false}) {
 const tokens=marked.lexer(text||'',{gfm:true,breaks:user});
 const blocks=[];let group=[];
 function flush(){if(group.length){blocks.push({html:safeMarkdown(group,user)});group=[];}}
 for(const token of tokens){if(token.type==='code'){flush();blocks.push({code:token});}else group.push(token);}
 flush();
 function openLink(event){
  const link=event.target.closest('a[href]');if(!link)return;
  const url=link.getAttribute('href');if(!/^https?:\/\//i.test(url||'')){event.preventDefault();return;}
  event.preventDefault();if(onOpenBrowser)onOpenBrowser(url);else window.open(url,'_blank','noopener,noreferrer');
 }
 return <div className={'message-markdown'+(user?' user-markdown':'')} onClick={openLink}>{blocks.map((block,index)=>block.code
  ?<ChatCodeBlock key={index} token={block.code} user={user}/>
  :<div key={index} dangerouslySetInnerHTML={{__html:block.html}}/>)}</div>;
});
