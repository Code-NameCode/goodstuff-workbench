import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {githubRepository} from './github.mjs';

const execute=promisify(execFile);
export function browseFolders(input){
 if(input==='roots'&&process.platform==='win32'){
  const roots=[];
  for(let n=65;n<=90;n++){const root=String.fromCharCode(n)+':\\';try{if(fs.statSync(root).isDirectory())roots.push({name:root,path:root});}catch{}}
  return {path:'',parent:null,folders:roots};
 }
 const directory=fs.realpathSync(input&&input!=='roots'?path.resolve(input):os.homedir());
 if(!fs.statSync(directory).isDirectory())throw Error('Choose a directory');
 const folders=fs.readdirSync(directory,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>({name:entry.name,path:path.join(directory,entry.name)})).sort((a,b)=>a.name.localeCompare(b.name));
 const parent=path.dirname(directory);
 return {path:directory,parent:parent===directory?(process.platform==='win32'?'roots':null):parent,folders};
}

export function existingFolder(input){
 if(typeof input!=='string'||!input.trim())throw Error('Choose an existing folder');
 const directory=fs.realpathSync(path.resolve(input));
 if(!fs.statSync(directory).isDirectory())throw Error('Choose an existing folder');
 return directory;
}

export function inspectProjectFolder(input){
 const directory=existingFolder(input);
 const present=name=>fs.existsSync(path.join(directory,name));
 const frameworks=[];
 let scripts=[];
 if(present('package.json')){
  try{
   const file=path.join(directory,'package.json');
   if(fs.statSync(file).size<=1_000_000){
    const pkg=JSON.parse(fs.readFileSync(file,'utf8'));
    const deps={...pkg.dependencies,...pkg.devDependencies};
    frameworks.push('Node.js');
    for(const [key,label] of [['react','React'],['next','Next.js'],['vue','Vue'],['vite','Vite'],['express','Express']])if(deps[key])frameworks.push(label);
    scripts=Object.keys(pkg.scripts||{}).slice(0,50);
   }
  }catch{}
 }
 if(present('pyproject.toml')||present('requirements.txt'))frameworks.push('Python');
 if(present('Cargo.toml'))frameworks.push('Rust');
 if(present('go.mod'))frameworks.push('Go');
 return {frameworks,scripts,git:present('.git')};
}

export async function cloneProject(repository,destination){
 const repo=githubRepository(repository);
 if(fs.existsSync(destination))throw Error('The destination already exists. Choose a different parent folder.');
 fs.mkdirSync(path.dirname(destination),{recursive:true});
 try{
  await execute('git',['clone','--','https://github.com/'+repo+'.git',destination],{timeout:180000,windowsHide:true,maxBuffer:2_000_000,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}});
 }catch{throw Error('Could not clone the repository. Check the URL, network, Git installation and repository access.');}
 return destination;
}

export async function updateGitOrigin(directory,repository){
 const repo=githubRepository(repository);
 const options={cwd:directory,timeout:10000,windowsHide:true,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}};
 let root;
 try{root=(await execute('git',['rev-parse','--show-toplevel'],options)).stdout.trim();}catch{throw Error('This folder is not a Git repository.');}
 if(path.relative(fs.realpathSync.native(root),fs.realpathSync.native(directory))!=='')throw Error('The project folder must be the Git repository root to change its origin.');
 let exists=true;
 try{await execute('git',['remote','get-url','origin'],options);}catch{exists=false;}
 try{await execute('git',['remote',exists?'set-url':'add','origin','https://github.com/'+repo+'.git'],options);}
 catch{throw Error('Could not update the local Git origin. Check repository permissions.');}
}
