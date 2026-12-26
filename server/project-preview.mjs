import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {stripVTControlCharacters} from 'node:util';

const host='127.0.0.1';
const windows=process.platform==='win32';
const frameworks=[
 {name:'Next.js',package:'next',args:port=>['dev','--hostname',host,'--port',String(port)]},
 {name:'Vite',package:'vite',args:port=>['--host',host,'--port',String(port),'--strictPort']},
 {name:'Create React App',package:'react-scripts',args:()=>['start']},
];
const mime={
 '.html':'text/html; charset=utf-8','.htm':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json',
 '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp',
 '.gif':'image/gif','.avif':'image/avif','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2',
 '.ttf':'font/ttf','.otf':'font/otf','.wasm':'application/wasm','.webmanifest':'application/manifest+json',
 '.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.ogg':'audio/ogg','.txt':'text/plain; charset=utf-8',
};

function projectFramework(directory){
 try{
  const file=path.join(directory,'package.json');
  if(fs.statSync(file).size>256_000)return null;
  const info=JSON.parse(fs.readFileSync(file,'utf8'));
  const dependencies={...info.dependencies,...info.devDependencies};
  return frameworks.find(framework=>Object.hasOwn(dependencies,framework.package))||null;
 }catch{return null;}
}

function executable(directory,framework){
 try{
  const locate=createRequire(path.join(directory,'package.json'));
  const manifest=locate.resolve(framework.package+'/package.json');
  const {bin}=JSON.parse(fs.readFileSync(manifest,'utf8'));
  const target=typeof bin==='string'?bin:bin?.[framework.package];
  if(typeof target!=='string')throw Error();
  const file=path.resolve(path.dirname(manifest),target);
  if(!file.startsWith(path.dirname(manifest)+path.sep)||!fs.statSync(file).isFile())throw Error();
  return file;
 }catch{throw Error(`Install this project's dependencies before starting ${framework.name}.`);}
}

function bind(server){
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,host,()=>{server.removeListener('error',reject);resolve(server.address().port);});
 });
}

async function freePort(){
 const server=net.createServer();
 const port=await bind(server);
 await new Promise(resolve=>server.close(resolve));
 return port;
}

function acceptsConnections(port){
 return new Promise(resolve=>{
  const socket=net.connect({host,port});
  const finish=result=>{socket.destroy();resolve(result);};
  socket.setTimeout(450,()=>finish(false));
  socket.once('error',()=>finish(false));
  socket.once('connect',()=>finish(true));
 });
}

function stopProcess(child){
 if(!child?.pid||child.exitCode!==null||child.signalCode)return;
 if(windows){
  const taskkill=path.join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe');
  execFile(taskkill,['/PID',String(child.pid),'/T','/F'],{windowsHide:true},error=>{if(error)child.kill();});
 }else{
  try{process.kill(-child.pid,'SIGTERM');}catch{child.kill();}
  const timer=setTimeout(()=>{if(child.exitCode===null&&!child.signalCode)try{process.kill(-child.pid,'SIGKILL');}catch{}},2500);
  timer.unref();
 }
}

function publicPath(relative){
 return !relative.includes('\\')&&!relative.includes(':')&&!relative.split('/').some(part=>part.startsWith('.')||part==='node_modules');
}

export function createProjectPreviews({findProject,safeFile}){
 const runs=new Map(),staticHosts=new Map();

 function status(projectId){
  const project=findProject(projectId);
  const run=runs.get(projectId);
  const framework=run?.framework||projectFramework(project.path);
  return {framework:framework?.name||null,state:run?.state||'stopped',url:run?.state==='running'?run.url:null,error:run?.error||''};
 }

 async function start(projectId){
  const project=findProject(projectId);
  const previous=runs.get(projectId);
  if(['starting','running','stopping'].includes(previous?.state))return status(projectId);
  if(previous?.child?.pid&&previous.child.exitCode===null&&!previous.child.signalCode)throw Error('The previous server process is still closing. Try again shortly.');
  const framework=projectFramework(project.path);
  if(!framework)throw Error('This project has no supported Next.js, Vite, or Create React App dependency.');
  const file=executable(project.path,framework);
  const run={framework,state:'starting',log:'',error:'',child:null};
  runs.set(projectId,run);
  try{
   const port=await freePort();
   if(run.state!=='starting'||runs.get(projectId)!==run)return status(projectId);
   run.url=`http://${host}:${port}/`;
   const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.toUpperCase().startsWith('WORKBENCH_')));
   Object.assign(env,{HOST:host,PORT:String(port),BROWSER:'none'});
   if(process.versions.electron)env.ELECTRON_RUN_AS_NODE='1';
   const child=run.child=spawn(process.execPath,[file,...framework.args(port)],{
    cwd:project.path,env,windowsHide:true,detached:!windows,stdio:['ignore','pipe','pipe'],
   });
   function log(chunk){run.log=(run.log+stripVTControlCharacters(chunk.toString())).slice(-2000);}
   child.stdout.on('data',log);child.stderr.on('data',log);
   child.once('error',error=>{run.state='failed';run.error=error.message;});
   child.once('close',code=>{
    if(run.state==='stopping'){runs.delete(projectId);return;}
    if(run.state==='failed')return;
    run.state='failed';
    run.error=code===0?'The project server exited.':(run.log.trim()||`The project server exited with code ${code}.`);
   });
   const started=Date.now();
   async function check(){
    if(run.state!=='starting')return;
    const listening=await acceptsConnections(port);
    if(run.state!=='starting')return;
    if(listening){run.state='running';return;}
    if(Date.now()-started>45_000){run.state='failed';run.error=run.log.trim()||'The project server did not start within 45 seconds.';stopProcess(child);return;}
    setTimeout(check,350).unref();
   }
   setTimeout(check,350).unref();
  }catch(error){run.state='failed';run.error=error.message;}
  return status(projectId);
 }

 function stopRun(projectId){
  const run=runs.get(projectId);
  if(run?.child&&run.child.exitCode===null&&!run.child.signalCode&&run.state!=='stopping'){
   run.state='stopping';stopProcess(run.child);
  }else if(run?.state!=='stopping'){
   if(run)run.state='stopped';
   runs.delete(projectId);
  }
 }

 function stop(projectId){findProject(projectId);stopRun(projectId);return status(projectId);}

 async function staticHost(projectId,prefix){
  const root=fs.realpathSync(safeFile(projectId,prefix));
  const server=http.createServer((req,res)=>{
   try{
    if(req.headers.host!==`${host}:${server.address().port}`||!['GET','HEAD'].includes(req.method)){res.writeHead(403).end();return;}
    let relative=decodeURIComponent(new URL(req.url,`http://${host}`).pathname).replace(/^\//,'');
    if(!publicPath(relative))throw Error();
    if(!relative||relative.endsWith('/'))relative+='index.html';
    const candidate=fs.realpathSync(path.resolve(root,relative));
    if(!candidate.startsWith(root+path.sep)||!publicPath(path.relative(root,candidate).split(path.sep).join('/')))throw Error();
    const ext=path.extname(candidate).toLowerCase();
    if(!Object.hasOwn(mime,ext)||!fs.statSync(candidate).isFile())throw Error();
    const headers={'Content-Type':mime[ext],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
    if(req.method==='HEAD'){res.writeHead(200,headers).end();return;}
    const stream=fs.createReadStream(candidate);
    stream.once('error',()=>{if(!res.headersSent)res.writeHead(404);res.end();});
    stream.once('open',()=>{res.writeHead(200,headers);stream.pipe(res);});
    res.once('close',()=>stream.destroy());
   }catch{res.writeHead(404,{'Content-Type':'text/plain'}).end('Preview file not found');}
  });
  const port=await bind(server);
  server.unref();
  return {server,origin:`http://${host}:${port}`};
 }

 async function open(projectId,selected=''){
  const current=status(projectId);
  if(current.url)return {url:current.url};
  if(current.framework)throw Error(current.state==='starting'?'The project server is starting. Open the preview when it is ready.':`Start the ${current.framework} server to preview this project.`);
  const candidates=/\.html?$/i.test(selected)?[['',selected]]:[['','index.html'],['dist','index.html'],['public','index.html']];
  const entry=candidates.find(([prefix,file])=>{
   if(!publicPath(file))return false;
   try{return fs.statSync(safeFile(projectId,prefix?prefix+'/'+file:file)).isFile();}catch{return false;}
  });
  if(!entry)throw Error('Select an HTML file or add an index.html to preview this project.');
  const [prefix,file]=entry;
  const key=projectId+':'+prefix;
  if(!staticHosts.has(key)){
   const pending=staticHost(projectId,prefix).catch(error=>{staticHosts.delete(key);throw error;});
   staticHosts.set(key,pending);
  }
  const {origin}=await staticHosts.get(key);
  return {url:origin+'/'+file.split('/').map(encodeURIComponent).join('/')};
 }

 function disposeProject(projectId){
  stopRun(projectId);
  for(const [key,pending] of staticHosts)if(key.startsWith(projectId+':')){
   staticHosts.delete(key);
   pending.then(({server})=>server.close()).catch(()=>{});
  }
 }

 function close(){
  for(const key of runs.keys())disposeProject(key);
  for(const pending of staticHosts.values())pending.then(({server})=>server.close()).catch(()=>{});
  staticHosts.clear();
 }

 return {status,start,stop,open,disposeProject,close};
}
