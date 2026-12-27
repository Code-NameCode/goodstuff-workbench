import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';

const now=()=>new Date().toISOString();
const hash=b=>createHash('sha256').update(b).digest('hex');
const validId=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
const allowed=['src','public','index.html'];
function scan(dir,copyTo){
 if(fs.lstatSync(dir).isSymbolicLink())throw Error('Source directory cannot be a symbolic link');
 const files={};let bytes=0;
 function visit(rel){
  const p=path.join(dir,rel);if(!fs.existsSync(p)){if(rel==='public')return;throw Error('Missing '+rel);}
  const s=fs.lstatSync(p);
  if(s.isSymbolicLink())throw Error('Symbolic links are not supported in interface source: '+rel);
  if(s.isDirectory()){for(const name of fs.readdirSync(p).sort())if(!name.startsWith('.'))visit(rel+'/'+name);return;}
  if(!s.isFile())throw Error('Unsupported source entry: '+rel);
  bytes+=s.size;if(bytes>50_000_000||Object.keys(files).length>=2000)throw Error('Interface source exceeds build limits');
  const b=fs.readFileSync(p);files[rel]=hash(b);
  if(copyTo){const dest=path.join(copyTo,rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,b);}
 }
 for(const p of allowed)visit(p);
 if(!files['src/main.jsx'])throw Error('Missing src/main.jsx');
 return files;
}
function changes(before,after){
 return [...new Set([...Object.keys(before),...Object.keys(after)])].sort().filter(p=>before[p]!==after[p]).map(p=>({path:p,status:!before[p]?'added':!after[p]?'deleted':'modified'}));
}
export function createSelfEdit({root,data,db,changed,broadcast,workspace,busy}){
 const home=path.resolve(data,'self-edit'),draft=path.join(home,'source'),baseline=path.join(home,'baseline'),releases=path.join(home,'releases');
 let checkout=path.resolve(process.env.WORKBENCH_SELF_SOURCE||db.selfEdit?.sourcePath||root);
 let deps=path.join(checkout,'node_modules');
 const bundled=path.join(root,'dist');
 const available=()=>fs.existsSync(path.join(checkout,'src/main.jsx'))&&fs.existsSync(path.join(checkout,'package.json'))&&fs.existsSync(path.join(deps,'vite/bin/vite.js'));
 const s=db.selfEdit??={projectId:null,status:'disabled',active:null,previous:null,candidate:null,error:null,log:'',history:[]};
 if(s.status==='building'){s.status='failed';s.error='The previous build was interrupted. Validate your draft again.';}
 const releaseDir=id=>{if(!validId(id))throw Error('Invalid release');return path.join(releases,id);};
 const sourceFor=id=>id?path.join(releaseDir(id),'source'):baseline;
 const distFor=id=>id?path.join(releaseDir(id),'dist'):bundled;
 const usable=id=>{try{return fs.existsSync(path.join(distFor(id),'index.html'))}catch{return false}};
 const activeDist=()=>process.env.WORKBENCH_SAFE_MODE==='1'||!usable(s.active)?bundled:distFor(s.active);
 const status=()=>({...s,sourcePath:checkout,sourceLocked:!!process.env.WORKBENCH_SELF_SOURCE,available:available(),safeMode:process.env.WORKBENCH_SAFE_MODE==='1',busy:!!s.projectId&&busy(s.projectId)});
 function requireIdle(){if(s.status==='building'||(s.projectId&&busy(s.projectId)))throw Error('Wait for the current interface run or build to finish.');}
 function configureSource(location){
  requireIdle();
  if(process.env.WORKBENCH_SELF_SOURCE)throw Error('The source path is controlled by WORKBENCH_SELF_SOURCE.');
  if(typeof location!=='string'||!path.isAbsolute(location.trim()))throw Error('Choose an absolute path to the Workbench source checkout.');
  let resolved;try{resolved=fs.realpathSync(location.trim());}catch{throw Error('The source folder could not be found.');}
  if(!['src/main.jsx','package.json','node_modules/vite/bin/vite.js'].every(file=>fs.existsSync(path.join(resolved,file))))throw Error('Choose the Workbench source checkout with its dependencies installed. Run npm install in that folder first.');
  if(s.candidate?.status==='ready'){supersede();s.status='idle';}
  checkout=resolved;deps=path.join(checkout,'node_modules');s.sourcePath=checkout;changed();return status();
 }
 function ensureDraft(){
  if(!s.projectId||fs.existsSync(path.join(draft,'src/main.jsx')))return;
  if(!fs.existsSync(path.join(baseline,'src/main.jsx')))throw Error('The interface draft is incomplete and its baseline is unavailable.');
  // Repair incomplete managed drafts without replacing any user files.
  for(const name of allowed){
   const from=path.join(baseline,name),to=path.join(draft,name);
   if(fs.existsSync(from))fs.cpSync(from,to,{recursive:true,force:false,errorOnExist:false});
  }
  const pkg=path.join(draft,'package.json');
  if(!fs.existsSync(pkg)&&fs.existsSync(path.join(checkout,'package.json')))fs.copyFileSync(path.join(checkout,'package.json'),pkg);
 }
 function enable(){
  if(s.projectId){const p=db.projects.find(p=>p.id===s.projectId&&p.kind==='self');if(p){ensureDraft();return p;}throw Error('Self-edit project is missing');}
  if(!available())throw Error('Self-edit requires the Workbench source checkout and installed dependencies. Set WORKBENCH_SELF_SOURCE to that checkout and restart.');
  fs.mkdirSync(home,{recursive:true});
  if(!fs.existsSync(path.join(baseline,'src/main.jsx')))scan(checkout,baseline);
  if(!fs.existsSync(draft))scan(baseline,draft);
  if(!fs.existsSync(path.join(draft,'package.json')))fs.copyFileSync(path.join(checkout,'package.json'),path.join(draft,'package.json'));
  if(!fs.existsSync(path.join(draft,'README.md')))fs.writeFileSync(path.join(draft,'README.md'),'# Workbench interface project\n\nEdit src/, public/ or index.html. The host builds an isolated release for explicit review. Do not edit the installed application, server, dependencies or workspace data.\n');
  // Source control is optional; release snapshots and comparisons do not depend on Git.
  if(!fs.existsSync(path.join(draft,'.git'))&&spawnSync('git',['init','--quiet','-b','main'],{cwd:draft,timeout:5000}).status===0){
   spawnSync('git',['add','.'],{cwd:draft,timeout:5000});
   spawnSync('git',['-c','user.name=Workbench','-c','user.email=local@workbench.invalid','commit','-qm','Initial interface'],{cwd:draft,timeout:5000});
  }
  const p={id:randomUUID(),kind:'self',name:'Workbench interface',path:draft,description:'Editable copy of the Workbench frontend',created:now()};
  db.projects.unshift(p);s.projectId=p.id;s.status='idle';ensureDraft();changed();return p;
 }
 function detach(id){
  requireIdle();if(s.projectId!==id)throw Error('Interface project not found.');
  s.projectId=null;s.candidate=null;s.status='disabled';s.error=null;s.log='';
 }
 function decideCandidate(c,action,note){if(c?.cardId)workspace.decide(c.cardId,action,note);}
 function supersede(){if(s.candidate?.status==='ready'){s.candidate.status='superseded';decideCandidate(s.candidate,'reject','Replaced by a newer validation.');}}
 async function build({sessionId=null}={}){
  if(!s.projectId)throw Error('Enable self-edit first.');
  requireIdle();if(!available())throw Error('Workbench source/build dependencies are unavailable.');
  if(process.env.WORKBENCH_SAFE_MODE==='1')throw Error('Restart without safe mode before validating.');
  supersede();
  const base=s.active,id=randomUUID(),dir=releaseDir(id),stage=path.join(dir,'source'),dist=path.join(dir,'dist');
  s.status='building';s.error=null;s.log='';s.candidate=null;changed();
  let log='';
  try{
   fs.mkdirSync(stage,{recursive:true});
   const files=scan(draft,stage),before=scan(sourceFor(base)),diff=changes(before,files);
   if(!diff.length){s.status='idle';s.log='No interface changes to validate.';fs.rmSync(dir,{recursive:true,force:true});changed();return status();}
   // Never execute scripts or a build configuration supplied by the editable project.
   fs.copyFileSync(path.join(checkout,'package.json'),path.join(stage,'package.json'));
   // The frontend imports these read-only, browser-safe modules from the host checkout.
   // The editable draft never supplies server code to the build.
   fs.mkdirSync(path.join(stage,'server'),{recursive:true});
   for(const file of ['chat-time.mjs','inbox-types.mjs','provider-models.mjs']){
    fs.copyFileSync(path.join(checkout,'server',file),path.join(stage,'server',file));
   }
   fs.writeFileSync(path.join(stage,'vite.config.mjs'),"import react from '@vitejs/plugin-react'; export default {plugins:[react()],build:{chunkSizeWarningLimit:2000}};\n");
   fs.symlinkSync(deps,path.join(stage,'node_modules'),process.platform==='win32'?'junction':'dir');
   const result=await new Promise((resolve,reject)=>{
    const env={PATH:process.env.PATH,HOME:process.env.HOME,USERPROFILE:process.env.USERPROFILE,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,ELECTRON_RUN_AS_NODE:'1',NODE_ENV:'production'};
    const child=spawn(process.execPath,[path.join(deps,'vite/bin/vite.js'),'build','--config',path.join(stage,'vite.config.mjs'),'--outDir',dist,'--emptyOutDir'],{cwd:stage,env,stdio:['ignore','pipe','pipe'],windowsHide:true});
    const keep=b=>{log=(log+b.toString()).slice(-24000);};
    child.stdout.on('data',keep);child.stderr.on('data',keep);
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Interface build timed out'));},120000);
    child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('close',code=>{clearTimeout(timer);resolve(code);});
   });
   if(result!==0)throw Error('Interface compilation failed.');
   const html=fs.readFileSync(path.join(dist,'index.html'),'utf8');
   const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]);
   if(!assets.some(x=>x.endsWith('.js'))||assets.some(x=>!fs.existsSync(path.join(dist,x.slice(1)))))throw Error('Compiled interface assets are missing.');
   if(s.active!==base)throw Error('The running interface changed during validation. Validate again.');
   if(changes(files,scan(stage)).length)throw Error('Release source changed during the build.');
   s.candidate={id,status:'ready',files:diff,hashes:files,created:now(),sessionId,base,cardId:null};
   s.status='ready';s.log=log;
   const card=workspace.card({key:'self-update:'+id,projectId:s.projectId,kind:'self-update',title:'Interface update ready',summary:diff.length+' changed source file'+(diff.length===1?'':'s')+'. Production compilation passed. Review and apply to activate the new interface.',sessionId});
   s.candidate.cardId=card.id;changed();return status();
  }catch(e){
   s.status='failed';s.error=e.message;s.log=log;fs.rmSync(dir,{recursive:true,force:true});workspace.card({key:'self-failure:'+id,projectId:s.projectId,kind:'failure',title:'Interface build failed',summary:e.message+' The running interface is unchanged. '+log.slice(-1800),sessionId});changed();return status();
  }finally{const link=path.join(stage,'node_modules');try{if(fs.lstatSync(link).isSymbolicLink())fs.unlinkSync(link)}catch{}}
 }
 function requireCandidate(id){if(s.status!=='ready'||s.candidate?.status!=='ready'||s.candidate.id!==id)throw Error('This interface build is no longer awaiting approval.');return s.candidate;}
 function apply(id){
  requireIdle();if(process.env.WORKBENCH_SAFE_MODE==='1')throw Error('Safe mode is enabled.');
  const c=requireCandidate(id);if(c.base!==s.active||changes(c.hashes,scan(draft)).length)throw Error('Draft changed since validation. Validate again.');
  if(!usable(id)||changes(c.hashes,scan(sourceFor(id))).length)throw Error('Validated release is incomplete.');
  s.previous=s.active;s.active=id;s.status='applied';c.status='applied';s.history.unshift({id,at:now(),files:c.files});decideCandidate(c,'approve','Validated interface activated.');changed();broadcast('self.applied',{release:id});return status();
 }
 function reject(id){requireIdle();const c=requireCandidate(id);c.status='rejected';s.status='rejected';decideCandidate(c,'reject','Interface update rejected. Draft retained.');changed();return status();}
 function rollback({bundled:factory=false}={}){
  // Recovery remains available outside the renderer, including while a run is in progress.
  const target=factory?null:s.previous;if(!usable(target))throw Error('Recovery interface is unavailable.');
  if(s.candidate?.status==='ready'){s.candidate.status='superseded';decideCandidate(s.candidate,'reject','Interface recovery invalidated this build.');}
  const old=s.active;s.active=target;s.previous=old;if(s.status!=='building')s.status='rolled-back';s.error=null;changed();broadcast('self.applied',{release:target});return status();
 }
 function diff(id,rel){
  const c=requireCandidate(id);if(!c.files.some(f=>f.path===rel))throw Error('File is not part of this release.');
  function read(src){const p=path.join(src,rel);if(!fs.existsSync(p))return '';const st=fs.statSync(p);if(st.size>200000)return '[File too large for text preview]';const b=fs.readFileSync(p);return b.includes(0)?'[Binary file]':b.toString('utf8');}
  return {original:read(sourceFor(c.base)),modified:read(sourceFor(c.id))};
 }
 return {status,configureSource,enable,detach,build,apply,reject,rollback,diff,activeDist,requireIdle,ensureDraft};
}
