import fs from 'node:fs';
import path from 'node:path';
import {spawn,spawnSync} from 'node:child_process';

function windowsCode(){
 const standardLocations=[
  process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Programs','Microsoft VS Code','Code.exe'),
  process.env.ProgramFiles&&path.join(process.env.ProgramFiles,'Microsoft VS Code','Code.exe'),
 ];
 const installed=standardLocations.find(file=>file&&fs.existsSync(file));
 if(installed)return installed;
 const result=spawnSync('where.exe',['code'],{encoding:'utf8',timeout:3000,windowsHide:true});
 for(const entry of (result.stdout||'').trim().split(/\r?\n/)){
  if(!path.isAbsolute(entry))continue;
  const executable=path.extname(entry).toLowerCase()==='.exe'?entry:path.resolve(path.dirname(entry),'..','Code.exe');
  if(fs.existsSync(executable))return executable;
 }
 throw Error('Visual Studio Code was not found. Install it or add its code command to PATH.');
}

export async function openLocalFile(file,action,{allowDirectory=false}={}){
 const target=fs.realpathSync(file);
 const stat=fs.statSync(target);
 const directory=allowDirectory&&action==='explorer'&&stat.isDirectory();
 if(!stat.isFile()&&!directory)throw Error('Select an existing file.');
 const windows=process.platform==='win32';
 const mac=process.platform==='darwin';
 let command,args;
 if(action==='vscode'){
  command=windows?windowsCode():mac?'open':'code';
  args=mac?['-a','Visual Studio Code',target]:[target];
 }else if(action==='explorer'){
  command=windows?path.join(process.env.SystemRoot||'C:\\Windows','explorer.exe'):mac?'open':'xdg-open';
  args=directory?[target]:windows?['/select,'+target]:mac?['-R',target]:[path.dirname(target)];
 }else throw Error('Unknown artifact action');
 await new Promise((resolve,reject)=>{
  const child=spawn(command,args,{detached:true,stdio:'ignore'});
  child.once('error',()=>reject(Error(action==='vscode'?'Could not start Visual Studio Code.':'Could not open the file explorer.')));
  child.once('spawn',()=>{child.unref();resolve();});
 });
}
