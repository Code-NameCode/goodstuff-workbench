import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';

const types={'.html':'text/html; charset=utf-8','.htm':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json',
 '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp',
 '.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.wasm':'application/wasm',
 '.pdf':'application/pdf','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8',
 '.markdown':'text/plain; charset=utf-8','.csv':'text/plain; charset=utf-8'};
function permitted(relative){
 return relative&&!relative.includes('\\')&&!relative.split('/').some(p=>!p||p==='..'||p==='.'||p.startsWith('.')||
  /^(?:node_modules|private)$/i.test(p)||/(?:credentials?|secrets?|service-account|access-token)/i.test(p)||/\.(?:pem|key|env|log)$/i.test(p))&&!!types[path.extname(relative).toLowerCase()];
}
export function createArtifactPreviews({findProject,safeFile}){
 const grants=new Map(),ttl=15*60*1000;
 function grant({projectId,file,content,origins=[]}){
  findProject(projectId);
  if(!permitted(file)||!/\.html?$/i.test(file))throw Error('Select a project HTML file');
  safeFile(projectId,file);
  if(typeof content!=='string'||content.length>2_000_000)throw Error('HTML preview is too large');
  const allowed=[...new Set(origins)].slice(0,8).map(origin=>{
   const u=new URL(origin);if(!/^https:\/\/[a-z\d.-]+(?::\d{1,5})?$/i.test(origin)||u.protocol!=='https:'||u.origin!==origin||u.username||u.password)throw Error('Use an HTTPS origin');
   return u.origin;
  });
  for(const [key,g] of grants)if(g.expires<Date.now())grants.delete(key);
  if(grants.size>=100)throw Error('Too many open previews');
  const token=randomBytes(32).toString('base64url');
  grants.set(token,{projectId,file,content,origins:allowed,expires:Date.now()+ttl});
  return {token,url:'/api/artifact-assets/'+token+'/'+file.split('/').map(encodeURIComponent).join('/')};
 }
 function grantFile({projectId,file}){
  const project=findProject(projectId);
  if(typeof file!=='string'||!permitted(file))throw Error('This file cannot be opened in a browser.');
  const root=fs.realpathSync(project.path),real=fs.realpathSync(safeFile(projectId,file));
  const actual=path.relative(root,real).split(path.sep).join('/');
  const stat=fs.statSync(real);
  const html=/\.html?$/i.test(file),limit=html?8_000_000:32_000_000;
  if(!permitted(actual)||!stat.isFile()||stat.size>limit)throw Error('This file is unavailable or too large for browser preview.');
  const now=Date.now();
  for(const [key,g] of grants)if(g.expires<now)grants.delete(key);
  if(grants.size>=100)throw Error('Too many open previews');
  const token=randomBytes(32).toString('base64url');
  grants.set(token,{projectId,file,content:null,origins:[],fileOnly:!html,expires:now+ttl});
  return {token,url:'/api/artifact-assets/'+token+'/'+file.split('/').map(encodeURIComponent).join('/')};
 }
 function close(token){grants.delete(token);}
 function serve(req,res,url){
  const match=url.pathname.match(/^\/api\/artifact-assets\/([\w-]+)\/(.+)$/);
  if(!match)return false;
  const g=grants.get(match[1]);
  if(req.method!=='GET'||!g||g.expires<Date.now()){res.writeHead(404);res.end();return true;}
  try{
   const rel=decodeURIComponent(match[2]);
   if(!permitted(rel)||(g.fileOnly&&rel!==g.file))throw Error();
   const file=safeFile(g.projectId,rel),base=fs.realpathSync(findProject(g.projectId).path),real=fs.realpathSync(file);
   const actual=path.relative(base,real).split(path.sep).join('/');
   if(!permitted(actual)||!fs.statSync(real).isFile()||fs.statSync(real).size>(g.fileOnly?32_000_000:8_000_000))throw Error();
   const ext=path.extname(rel).toLowerCase(),prefix='/api/artifact-assets/'+match[1]+'/';
   let bytes=rel===g.file&&typeof g.content==='string'?Buffer.from(g.content):fs.readFileSync(real);
   if(['.html','.htm','.css','.js','.mjs'].includes(ext)){
    let text=bytes.toString('utf8');
    // Resolve project-root URLs inside the capability namespace.
    text=text.replace(/(["'\x60(])\/(?!\/|api\/)([^\s"'\x60)<>]*)/g,(_,q,p)=>q+prefix+p);
    bytes=Buffer.from(text);
   }
   const host=String(req.headers.host||'');
   if(!/^[a-z\d.\-\[\]:]+$/i.test(host))throw Error();
   const forwarded=String(req.headers['x-forwarded-host']||'');
   const source='http://'+host+prefix,secureSource='https://'+host+prefix;
   const proxySource=/^[a-z\d.-]+\.ts\.net:8443$/i.test(forwarded)?' https://'+forwarded+prefix:'';
   const local=source+' '+secureSource+proxySource;
   const remote=g.origins.join(' ');
   const policy="default-src 'none'; script-src 'unsafe-inline' "+local+' '+remote+"; style-src 'unsafe-inline' "+local+' '+remote+
    "; img-src data: blob: "+local+' '+remote+"; font-src data: "+local+' '+remote+"; connect-src "+local+' '+remote+
    "; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-scripts";
   res.writeHead(200,{'Content-Type':types[ext],'Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Access-Control-Allow-Origin':'*','Cross-Origin-Resource-Policy':'cross-origin','Content-Security-Policy':policy});
   res.end(bytes);
  }catch{res.writeHead(404,{'Cache-Control':'no-store'});res.end();}
  return true;
 }
 return {grant,grantFile,close,serve};
}
