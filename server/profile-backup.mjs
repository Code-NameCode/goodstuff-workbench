import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomBytes,randomUUID,scryptSync,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';

const magic=Buffer.from('WBPROF01');
const vaultFiles=new Set(['pi-providers.enc','connections.enc','connection-clients.enc','research-search.enc']);
const maxBytes=8*1024**3;
const excluded=new Set(['paired-devices.json','profile-backup','pi-sessions','node_modules','.cache']);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function key(password,salt){
 if(typeof password!=='string'||password.length<12||password.length>1024)throw Error('Use a backup password of at least 12 characters.');
 return scryptSync(password,salt,32,{maxmem:128*1024*1024,N:65536});
}
function vault(bytes,name,encrypt){
 const storage=globalThis.workbenchSecretStorage;
 if(storage)return encrypt?storage.encrypt(bytes.toString()):Buffer.from(storage.decrypt(bytes));
 const secret=Buffer.from(process.env.WORKBENCH_VAULT_KEY||'','base64');
 if(secret.length!==32)throw Error('Secure vault unavailable for '+name);
 const connection=name==='connections.enc'||name==='connection-clients.enc';
 if(encrypt){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret,iv),out=Buffer.concat([cipher.update(bytes),cipher.final()]);
  return connection?Buffer.concat([iv,cipher.getAuthTag(),out]):Buffer.concat([iv,out,cipher.getAuthTag()]);
 }
 const tag=connection?bytes.subarray(12,28):bytes.subarray(-16),body=connection?bytes.subarray(28):bytes.subarray(12,-16);
 const decipher=createDecipheriv('aes-256-gcm',secret,bytes.subarray(0,12));decipher.setAuthTag(tag);
 return Buffer.concat([decipher.update(body),decipher.final()]);
}
function safeName(name){
 if(typeof name!=='string'||!name||name.length>4096||name.includes('\\')||name.includes('\0')||name.includes(':')||name.split('/').some(p=>!p||/[. ]$/.test(p)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)))throw Error('Unsafe backup path');
 return name;
}
function* walk(root,prefix,stats,project=false){
 if(!fs.existsSync(root))return;
 for(const entry of fs.readdirSync(root,{withFileTypes:true})){
  if(!project&&(excluded.has(entry.name)||entry.name.endsWith('.tmp')||entry.name.endsWith('.lock')))continue;
  const source=path.join(root,entry.name),name=prefix+'/'+entry.name;
  if(entry.isSymbolicLink()){stats.skipped.push(name);continue;}
  if(entry.isDirectory()){
   if(project)yield {name,source,directory:true};
   yield* walk(source,name,stats,project);
  }
  else if(entry.isFile())yield {name,source};
 }
}
function removeOwn(dir){fs.rmSync(dir,{recursive:true,force:true});}
export function applyPendingProfileRestore(data){
 const pending=data+'.profile-pending',recovery=data+'.profile-recovery';
 if(!fs.existsSync(pending)){
  if(!fs.existsSync(data)&&fs.existsSync(recovery))fs.renameSync(recovery,data);
  return;
 }
 if(!fs.existsSync(data)&&fs.existsSync(recovery)){fs.renameSync(pending,data);return;}
 if(fs.existsSync(data)&&globalThis.workbenchBackupTheme?.read()){
  fs.writeFileSync(path.join(data,'profile-desktop-theme.json'),globalThis.workbenchBackupTheme.read(),{mode:0o600});
 }
 if(fs.existsSync(recovery))removeOwn(recovery);
 const hadData=fs.existsSync(data);
 if(hadData)fs.renameSync(data,recovery);
 try{fs.renameSync(pending,data);}
 catch(error){if(hadData)fs.renameSync(recovery,data);throw error;}
 const theme=path.join(data,'profile-desktop-theme.json');
 if(fs.existsSync(theme)&&globalThis.workbenchBackupTheme){
  try{globalThis.workbenchBackupTheme.write(fs.readFileSync(theme,'utf8'));fs.unlinkSync(theme);}
  catch(error){fs.renameSync(data,pending);if(hadData)fs.renameSync(recovery,data);throw error;}
 }
}
export function createProfileBackup(data){
 const work=path.join(data,'profile-backup'),previews=new Map(),downloads=new Map();
 if(fs.existsSync(work)){
  for(const entry of fs.readdirSync(work,{withFileTypes:true})){
   if(entry.isDirectory()&&entry.name.startsWith('job-'))removeOwn(path.join(work,entry.name));
  }
 }
 function temporary(){fs.mkdirSync(work,{recursive:true});return fs.mkdtempSync(path.join(work,'job-'));}
 async function exportFile(password,preferences,projects){
  const salt=randomBytes(16),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(password,salt),iv);
  const dir=temporary(),target=path.join(dir,'profile.wbp');
  const stats={skipped:[],files:0,bytes:0};
  async function* records(){
   const emit=function*(name,bytes){
    const header=Buffer.from(JSON.stringify({name,size:bytes.length,sha256:digest(bytes)})),length=Buffer.alloc(4);length.writeUInt32BE(header.length);
    yield length;yield header;yield bytes;
   };
   yield* emit('metadata.json',Buffer.from(JSON.stringify({version:1,created:new Date().toISOString(),preferences,desktopTheme:globalThis.workbenchBackupTheme?.read()||null,projects:projects.map(({id,name})=>({id,name})),stats})));
   async function* file(record){
    safeName(record.name);
    if(record.directory){
     const header=Buffer.from(JSON.stringify({name:record.name,size:0,sha256:digest(Buffer.alloc(0)),directory:true}));
     const length=Buffer.alloc(4);length.writeUInt32BE(header.length);yield length;yield header;return;
    }
    const size=fs.statSync(record.source).size,hash=createHash('sha256');
    stats.bytes+=size;stats.files++;
    if(stats.bytes>maxBytes)throw Error('Backup exceeds the 8 GB limit');
    for await(const chunk of fs.createReadStream(record.source))hash.update(chunk);
    const header=Buffer.from(JSON.stringify({name:record.name,size,sha256:hash.digest('hex'),mode:fs.statSync(record.source).mode&0o777})),length=Buffer.alloc(4);length.writeUInt32BE(header.length);
    yield length;yield header;
    let actual=0;const verification=createHash('sha256');
    for await(const chunk of fs.createReadStream(record.source)){actual+=chunk.length;verification.update(chunk);yield chunk;}
    if(actual!==size||verification.digest('hex')!==JSON.parse(header.toString()).sha256)throw Error('A file changed during backup. Retry while the workspace is idle.');
   }
   for(const record of walk(data,'data',stats)){
    if(record.name.startsWith('data/profile-backup/'))continue;
    if(record.name.startsWith('data/projects/'))continue;
    const name=record.name.slice(5);
    if(vaultFiles.has(name)){
     const bytes=vault(fs.readFileSync(record.source),name,false);
     stats.bytes+=bytes.length;stats.files++;yield* emit(record.name,bytes);
    }else yield* file(record);
   }
   for(const project of projects){
    if(!/^[a-zA-Z0-9_-]+$/.test(project.id)||!project.path||!fs.existsSync(project.path)){stats.skipped.push(project.name);continue;}
    const relative=path.relative(path.resolve(project.path),path.resolve(data));
    if(!relative||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative)))throw Error('A project contains the Workbench data directory. Move the data directory before backing up this project.');
    for(const record of walk(project.path,'projects/'+project.id,stats,true))yield* file(record);
   }
   yield* emit('complete.json',Buffer.from(JSON.stringify(stats)));
  }
  try{
   fs.writeFileSync(target,Buffer.concat([magic,salt,iv]),{mode:0o600});
   const output=fs.createWriteStream(target,{flags:'a'});
   await pipeline(Readable.from(records()),cipher,output);
   fs.appendFileSync(target,cipher.getAuthTag());
   return {file:target,stats,cleanup:()=>removeOwn(dir)};
  }catch(error){removeOwn(dir);throw error;}
 }
 async function preview(upload,password){
  const dir=temporary(),plain=path.join(dir,'plain'),stage=path.join(dir,'stage');
  fs.mkdirSync(stage);
  try{
   const size=fs.statSync(upload).size;if(size<52||size>maxBytes+100000000)throw Error('Invalid backup size');
   const fd=fs.openSync(upload,'r'),head=Buffer.alloc(36),tag=Buffer.alloc(16);
   try{fs.readSync(fd,head,0,36,0);fs.readSync(fd,tag,0,16,size-16);}finally{fs.closeSync(fd);}
   if(!head.subarray(0,8).equals(magic))throw Error('Unsupported backup format');
   const decipher=createDecipheriv('aes-256-gcm',key(password,head.subarray(8,24)),head.subarray(24,36));decipher.setAuthTag(tag);
   try{await pipeline(fs.createReadStream(upload,{start:36,end:size-17}),decipher,fs.createWriteStream(plain,{mode:0o600}));}
   catch{throw Error('Incorrect password or damaged backup');}
   const input=fs.openSync(plain,'r');let position=0,metadata,complete;const names=new Set();
   try{
    const length=fs.statSync(plain).size;
    function take(n){if(n<0||position+n>length)throw Error('Truncated backup');const b=Buffer.alloc(n);if(fs.readSync(input,b,0,n,position)!==n)throw Error('Truncated backup');position+=n;return b;}
    while(position<length){
     const n=take(4).readUInt32BE();if(n>8192)throw Error('Invalid backup header');
     const record=JSON.parse(take(n).toString());safeName(record.name);
     if(names.has(record.name)||!Number.isSafeInteger(record.size)||record.size<0||record.size>maxBytes)throw Error('Invalid backup entry');
     names.add(record.name);
     if(record.name==='metadata.json'||record.name==='complete.json'){
      if(record.size>20000000)throw Error('Invalid backup metadata');
      const bytes=take(record.size);if(digest(bytes)!==record.sha256)throw Error('Backup integrity check failed');
      if(record.name==='metadata.json')metadata=JSON.parse(bytes);else complete=JSON.parse(bytes);
      continue;
     }
     if(!record.name.startsWith('data/')&&!record.name.startsWith('projects/'))throw Error('Invalid backup section');
     const relative=record.name.startsWith('data/')?record.name.slice(5):record.name;
     safeName(relative);
     const target=path.join(stage,relative);
     if(record.directory){
      if(!record.name.startsWith('projects/')||record.size!==0||record.sha256!==digest(Buffer.alloc(0)))throw Error('Invalid directory entry');
      fs.mkdirSync(target,{recursive:true});continue;
     }
     fs.mkdirSync(path.dirname(target),{recursive:true});
     const out=fs.openSync(target,'wx',0o600),hash=createHash('sha256');let remaining=record.size;
     try{
      if(vaultFiles.has(relative)){
       if(remaining>20000000)throw Error('Invalid vault entry');
       const bytes=take(remaining);hash.update(bytes);fs.writeFileSync(out,vault(bytes,relative,true));remaining=0;
      }
      while(remaining){const bytes=take(Math.min(remaining,1024*1024));hash.update(bytes);fs.writeSync(out,bytes);remaining-=bytes.length;}
     }finally{fs.closeSync(out);}
     if(record.name.startsWith('projects/')&&Number.isInteger(record.mode))fs.chmodSync(target,record.mode&0o777);
     if(hash.digest('hex')!==record.sha256)throw Error('Backup integrity check failed');
    }
   }finally{fs.closeSync(input);}
   if(metadata?.version!==1||!complete||!fs.existsSync(path.join(stage,'workspace.json')))throw Error('Incomplete or unsupported backup');
   const workspace=JSON.parse(fs.readFileSync(path.join(stage,'workspace.json'),'utf8'));
   if(!Array.isArray(workspace.projects)||!Array.isArray(workspace.sessions))throw Error('Invalid workspace');
   for(const p of workspace.projects){
    if(!/^[a-zA-Z0-9_-]+$/.test(p.id))throw Error('Invalid project ID');
    const relative=p.kind==='self'&&fs.existsSync(path.join(stage,'self-edit','source'))?path.join('self-edit','source'):path.join('projects',p.id);
    fs.mkdirSync(path.join(stage,relative),{recursive:true});
    p.path=path.join(data,relative);
   }
   if(workspace.selfEdit?.sourcePath&&!fs.existsSync(workspace.selfEdit.sourcePath))delete workspace.selfEdit.sourcePath;
   fs.writeFileSync(path.join(stage,'workspace.json'),JSON.stringify(workspace,null,2),{mode:0o600});
   if(metadata.desktopTheme!==null&&metadata.desktopTheme!==undefined){
    const theme=JSON.parse(metadata.desktopTheme);
    if(!Array.isArray(theme.custom)||typeof theme.active!=='string')throw Error('Invalid desktop theme');
    fs.writeFileSync(path.join(stage,'profile-desktop-theme.json'),metadata.desktopTheme,{mode:0o600});
   }
   fs.rmSync(plain);
   const token=randomBytes(32).toString('hex');previews.set(token,{dir,stage,metadata,created:Date.now()});
   const timer=setTimeout(()=>{if(previews.delete(token))removeOwn(dir);},1800000);timer.unref();
   return {token,created:metadata.created,projects:metadata.projects,files:complete.files,bytes:complete.bytes,skipped:complete.skipped,preferences:metadata.preferences};
  }catch(error){removeOwn(dir);throw error;}
 }
 function commit(token){
  const entry=previews.get(token);if(!entry||Date.now()-entry.created>1800000)throw Error('Backup preview expired');
  const pending=data+'.profile-pending';if(fs.existsSync(pending))throw Error('A restore is already pending');
  fs.renameSync(entry.stage,pending);previews.delete(token);removeOwn(entry.dir);
  return {restartRequired:true,preferences:entry.metadata.preferences};
 }
 function registerDownload(result){
  const token=randomBytes(32).toString('hex');downloads.set(token,result);
  const timer=setTimeout(()=>{const item=downloads.get(token);if(item){downloads.delete(token);item.cleanup();}},3600000);timer.unref();
  return token;
 }
 function takeDownload(token){const item=downloads.get(token);if(!item)throw Error('Download expired');downloads.delete(token);return item;}
 function stageRecovery(){
  const recovery=data+'.profile-recovery',pending=data+'.profile-pending',temporary=pending+'.tmp';
  if(!fs.existsSync(recovery)||fs.existsSync(pending))throw Error('Recovery snapshot unavailable or restore already pending');
  try{removeOwn(temporary);fs.cpSync(recovery,temporary,{recursive:true,filter:source=>path.basename(source)!=='profile-backup'});fs.renameSync(temporary,pending);}
  catch(error){removeOwn(temporary);throw error;}
  return {restartRequired:true};
 }
 function recoveryAvailable(){return fs.existsSync(data+'.profile-recovery');}
 return {temporary,exportFile,preview,commit,registerDownload,takeDownload,stageRecovery,recoveryAvailable};
}
