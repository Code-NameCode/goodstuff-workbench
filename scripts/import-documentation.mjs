import {readFile,writeFile,mkdir} from 'node:fs/promises';
const source=process.argv[2];
if(!source)throw Error('Pass the HTML documentation file path.');
let html=await readFile(source,'utf8');
const marked=await readFile(new URL('../node_modules/marked/lib/marked.umd.js',import.meta.url),'utf8');
const license=await readFile(new URL('../node_modules/marked/LICENSE',import.meta.url),'utf8');
if(!html.includes('id="md-source"')||!html.includes('marked@12.0.0/marked.min.js'))throw Error('Unexpected documentation format.');
html=html.replace(/<link\s+rel="preconnect"[^>]*>\s*/gi,'')
 .replace(/<link\s+href="https:\/\/fonts\.googleapis\.com\/[^>]*>\s*/gi,'')
 .replace(/<script\s+src="https:\/\/cdn\.jsdelivr\.net\/npm\/marked@12\.0\.0\/marked\.min\.js"\s*><\/script>/i,
  '<script>\n/* '+license.replaceAll('*/','* /')+' */\n'+marked.replace(/<\/script/gi,'<\\/script')+'\n</script>')
 .replace(/<meta charset="utf-8"\s*\/>/i,`<meta charset="utf-8" />\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'" />`);
await mkdir('public/documentation',{recursive:true});
await writeFile('public/documentation/technical-reference.html',html);
