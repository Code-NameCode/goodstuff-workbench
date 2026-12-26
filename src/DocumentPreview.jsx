import React, {useState} from 'react';
import DOMPurify from 'dompurify';
import {marked} from 'marked';
import MarkdownPreview from './MarkdownPreview.jsx';

const policy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
export const isRenderableText=file=>/\.(html?|md|markdown)$/i.test(file||'');
export function RenderedFile({html,title}) {
 const safe = DOMPurify.sanitize(html, {
  FORBID_TAGS:['a','base','meta','link','form','iframe','object','embed','script'],
  WHOLE_DOCUMENT:true
 });
 const body = safe.replace(/<head>/i, '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '"><style>body{font:15px/1.6 system-ui;margin:24px;overflow-wrap:anywhere}img{max-width:100%}pre,table{max-width:100%;overflow:auto}td,th{border:1px solid #ccc;padding:4px 8px}</style>');
 return <iframe className="rendered-file" title={title} sandbox="" srcDoc={body}/>;
}
export function TextPreview({file,content,projectId,onOpen}) {
 if(/\.html?$/i.test(file))return <RenderedFile title={file} html={content}/>;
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
export function MessageMarkdown({text}) {
 const html=DOMPurify.sanitize(marked.parse(text), {
  FORBID_TAGS:['a','img','video','audio','iframe','form','style','svg','math','input','button'],
  ALLOWED_ATTR:['class']
 });
 return <div className="message-markdown" dangerouslySetInnerHTML={{__html:html}}/>;
}
