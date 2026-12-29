const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";

export function templateDocument({html='',css='',js=''}={}){
 const meta=`<meta http-equiv="Content-Security-Policy" content="${policy}">`;
 const style=css?`<style>${String(css).replace(/<\/style/gi,'<\\/style')}</style>`:'';
 const script=js?`<script>${String(js).replace(/<\/script/gi,'<\\/script')}</script>`:'';
 let source=String(html||'');
 const doctype=source.match(/^\s*<!doctype[^>]*>/i)?.[0]||'';
 if(doctype)source=source.slice(doctype.length);
 if(/<\/head\s*>/i.test(source))source=source.replace(/<\/head\s*>/i,match=>style+match);
 else source=style+source;
 if(/<\/body\s*>/i.test(source))source=source.replace(/<\/body\s*>/i,match=>script+match);
 else source+=script;
 return doctype+meta+source;
}
