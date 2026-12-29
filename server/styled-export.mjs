import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Marked} from 'marked';
import {zipFiles} from './research-export.mjs';

export const exportCss=`
:root{color-scheme:light;--ink:#18241f;--muted:#53645b;--accent:#16734a}
*{box-sizing:border-box}body{margin:0;background:#f4f7f5;color:var(--ink);font:16px/1.65 system-ui,sans-serif}
main{max-width:900px;margin:32px auto;padding:clamp(20px,5vw,56px);background:white;border:1px solid #dce5df;border-radius:16px}
h1,h2,h3{line-height:1.25;letter-spacing:-.025em}h1,h2{border-bottom:1px solid #dce5df;padding-bottom:.35em}
a{color:var(--accent)}img{max-width:100%;height:auto}pre{background:#eef3ef;padding:16px;border-radius:8px;overflow:auto}
code{font-family:ui-monospace,monospace}blockquote{border-left:4px solid var(--accent);margin-left:0;padding-left:16px;color:var(--muted)}
table{border-collapse:collapse;max-width:100%;display:block;overflow:auto}th,td{border:1px solid #dce5df;padding:8px 12px}th{background:#eef3ef}
@media print{body{background:white}main{margin:0;border:0;padding:0}}
`;
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const assetDir=fileURLToPath(new URL('../public/research-templates/',import.meta.url));
function safeLink(href){
 const value=String(href||'').trim();
 return /^(?:https?:\/\/|mailto:|#)/i.test(value)&&!/[\x00-\x20]/.test(value)?value:'';
}
function image(href){
 const match=String(href).match(/^(quick|deep|extended)-(banner|logo)\.svg$/);
 if(match){
  try{
   const file=[assetDir+match[0],fileURLToPath(new URL('../dist/research-templates/'+match[0],import.meta.url))].find(p=>fs.existsSync(p));
   return file?'data:image/svg+xml;base64,'+fs.readFileSync(file).toString('base64'):'';
  }catch{return '';}
 }
 return /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/i.test(href||'')?href:'';
}
const markdown=new Marked({gfm:true,renderer:{
 html(token){
  return token.text.split(/(<[^>]*>)/g).map(part=>{
   const match=part.match(/^<(\/?)(br|sub|sup|details|summary|b|strong|em|i|p|div|span|ul|ol|li)\s*\/?>$/i);
   return match?'<'+match[1]+match[2].toLowerCase()+'>':escape(part);
  }).join('');
 },
 link(token){const label=this.parser.parseInline(token.tokens),url=safeLink(token.href);return url?'<a href="'+escape(url)+'" rel="noopener noreferrer">'+label+'</a>':label;},
 image(token){const src=image(token.href);return src?'<img src="'+escape(src)+'" alt="'+escape(token.text)+'">':escape(token.text);}
}});
export function styledHtml({title,content}){
 return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
  '<title>'+escape(title)+'</title><style>'+exportCss+'</style></head><body><main><header><h1>'+escape(title)+'</h1></header>'+
  markdown.parse(String(content||''))+'</main></body></html>';
}
export function styledMarkdown({content}){
 return '<!-- theme: goodstuff; stylesheet: goodstuff.css -->\n\n'+String(content||'');
}
export function styledExport(item,format){
 const name=String(item.title||'document').replace(/[^\p{L}\p{N} _-]/gu,'_').trim().slice(0,100)||'document';
 if(format==='html')return {name:name+'.html',mime:'text/html; charset=utf-8',bytes:Buffer.from(styledHtml(item))};
 if(format==='md')return {name:name+'.md',mime:'text/markdown; charset=utf-8',bytes:Buffer.from(styledMarkdown(item))};
 if(format==='md-css')return {name:name+'.zip',mime:'application/zip',bytes:zipFiles([[name+'.md',styledMarkdown(item)],['goodstuff.css',exportCss]])};
 throw Error('Unknown export format');
}
