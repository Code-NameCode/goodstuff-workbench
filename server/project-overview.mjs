import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {projectFiles} from './composer.mjs';

const exec=promisify(execFile);
const readmeDirectories=['.github','','docs'];
const markdown=/\.(?:md|markdown|mdown|mkd|mkdn|mdwn)$/i;
const rulePaths=['AGENTS.md','CLAUDE.md','GEMINI.md','PROJECT_RULES.md','.github/copilot-instructions.md'];
const readmeLimit=500*1024;

function textFile(projectId,relative,safeFile){
 try{
  const file=safeFile(projectId,relative);
  const stat=fs.statSync(file);
  if(!stat.isFile())return null;
  const descriptor=fs.openSync(file,'r');
  try{
   const bytes=Buffer.alloc(Math.min(stat.size,readmeLimit));
   const size=fs.readSync(descriptor,bytes,0,bytes.length,0);
   if(bytes.subarray(0,size).includes(0))return null;
   return {path:relative,content:bytes.toString('utf8',0,size),truncated:stat.size>size,markdown:markdown.test(relative)};
  }finally{fs.closeSync(descriptor);}
 }catch{return null;}
}

function readme(project,safeFile){
 for(const folder of readmeDirectories){
  try{
   const directory=safeFile(project.id,folder);
   const candidates=fs.readdirSync(directory,{withFileTypes:true}).filter(entry=>entry.isFile()&&/^readme(?:\.[a-z0-9]+)?$/i.test(entry.name));
   candidates.sort((a,b)=>Number(markdown.test(b.name))-Number(markdown.test(a.name))||a.name.localeCompare(b.name));
   for(const {name} of candidates){
    const file=textFile(project.id,folder?folder+'/'+name:name,safeFile);
    if(file)return file;
   }
  }catch{}
 }
 return null;
}

async function git(directory,args){
 try{
  const {stdout}=await exec('git',['--no-optional-locks',...args],{cwd:directory,encoding:'utf8',maxBuffer:2_000_000,timeout:4000,windowsHide:true});
  return stdout;
 }catch{return null;}
}

function webRemote(value){
 if(!value)return null;
 try{
  const remote=value.trim();
  const ssh=remote.match(/^[^@\s]+@([\w.-]+):([^\s]+)$/);
  const source=new URL(ssh?`https://${ssh[1]}/${ssh[2]}`:remote);
  const url=source.protocol==='ssh:'&&source.hostname?new URL(`https://${source.hostname}${source.pathname}`):source;
  if(!url.hostname||!['http:','https:'].includes(url.protocol))return null;
  url.username='';url.password='';url.search='';url.hash='';
  url.pathname=url.pathname.replace(/\.git\/?$/,'');
  return url.href;
 }catch{return null;}
}

function workingChanges(output,prefix){
 const records=(output||'').split('\0');
 const changes=[];
 for(let index=0;index<records.length;index++){
  const row=records[index];
  if(!row)continue;
  const status=row.slice(0,2);
  const file=row.slice(3);
  if(/[RC]/.test(status))index++;
  if(prefix&&!file.startsWith(prefix))continue;
  const relative=file.slice(prefix.length);
  if(relative)changes.push({path:relative,status,removed:status.includes('D')});
 }
 return {items:changes.slice(0,12),total:changes.length};
}

async function repository(project){
 const workingTree=await git(project.path,['rev-parse','--is-inside-work-tree']);
 if(workingTree?.trim()!=='true')return null;
 const [branch,origin,prefix,changes,history]=await Promise.all([
  git(project.path,['branch','--show-current']),git(project.path,['remote','get-url','origin']),
  git(project.path,['rev-parse','--show-prefix']),git(project.path,['status','--porcelain=v1','-z','--untracked-files=all','--','.']),
  git(project.path,['log','-6','--format=%h%x00%cI%x00%s','--','.']),
 ]);
 const commits=(history||'').trimEnd().split(/\r?\n/).filter(Boolean).map(line=>{
  const [id,date,subject]=line.split('\0');return {id,date,subject};
 });
 return {branch:branch?.trim()||'Detached HEAD',root:prefix!==null&&!prefix.trim(),remote:webRemote(origin),changes:workingChanges(changes,prefix?.trimEnd()||''),commits};
}

export async function projectOverview(project,safeFile){
 const repo=await repository(project);
 const files=projectFiles(project.path);
 const recentFiles=repo?[]:files.flatMap(relative=>{
  try{return [{path:relative,updated:fs.statSync(safeFile(project.id,relative)).mtime.toISOString()}];}catch{return [];}
 }).sort((a,b)=>b.updated.localeCompare(a.updated)).slice(0,10);
 return {repository:repo,readme:readme(project,safeFile),rules:rulePaths.map(file=>textFile(project.id,file,safeFile)).filter(Boolean),recentFiles,files};
}
