import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {githubRepository} from './github.mjs';

const execute=promisify(execFile);
export function publishRepository(project,remote){
 for(const candidate of [project.githubPublishRepo,remote,...(project.githubRepositories||[])]){
  if(!candidate)continue;
  try{return githubRepository(candidate);}catch{}
 }
 return null;
}
export function githubGitEnvironment(token){
 if(!token)return {};
 const credential=Buffer.from('x-access-token:'+token).toString('base64');
 return {GIT_CONFIG_COUNT:'2',GIT_CONFIG_KEY_0:'http.https://github.com/.extraHeader',GIT_CONFIG_VALUE_0:'Authorization: Basic '+credential,GIT_CONFIG_KEY_1:'http.https://github.com/.followRedirects',GIT_CONFIG_VALUE_1:'false'};
}
export async function gitCommand(directory,args,environment={}){
 try{
  const {stdout}=await execute('git',args,{cwd:directory,timeout:60000,windowsHide:true,maxBuffer:1_000_000,env:{...process.env,...environment,GIT_TERMINAL_PROMPT:'0'}});
  return stdout.trim();
 }catch(error){
  const detail=String(error.stderr||error.message||'').replace(/https:\/\/[^\s/@]+@/gi,'https://[redacted]@').slice(0,1200);
  let guidance='Check the Git output and try again.';
  if(/authentication|could not read username|permission denied|403|access denied/i.test(detail))guidance='Sign in to GitHub using Git Credential Manager or gh auth login, and check write access.';
  else if(/non.fast.forward|fetch first|rejected/i.test(detail))guidance='The remote branch has newer commits. Pull or reconcile the branches before pushing.';
  else if(/repository not found|404/i.test(detail))guidance='Check the repository URL and your access to it.';
  else if(/not a git repository/i.test(detail))guidance='Initialize Git in the project folder first.';
  throw Error(guidance+(detail?'\n'+detail:''));
 }
}
