import fs from 'node:fs';
import path from 'node:path';

const protectedNames=new Set(['.git','node_modules']);
function partsOf(relative){
 if(typeof relative!=='string'||!relative||relative.includes('\\')||relative.startsWith('/'))throw Error('Choose a project-relative path');
 const parts=relative.split('/');
 if(parts.some(part=>!part||part==='.'||part==='..'||protectedNames.has(part.toLowerCase())||/[<>:"|?*\x00-\x1f]/.test(part)||/[. ]$/.test(part)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)))throw Error('Invalid or protected path');
 return parts;
}
export function createFileManagement({findProject,activeProject,broadcast,recordFile}){
 function target(projectId,relative){
  const root=fs.realpathSync(findProject(projectId).path),parts=partsOf(relative);
  let current=root;
  for(const part of parts){
   current=path.join(current,part);
   try{if(fs.lstatSync(current).isSymbolicLink())throw Error('Symbolic links cannot be modified');}
   catch(error){if(error.code!=='ENOENT')throw error;}
  }
  return current;
 }
 function mutate({projectId,path:relative,action,name,content}){
  activeProject(projectId);
  const source=target(projectId,relative);
  let resultPath=relative;
  if(action==='create-file'||action==='create-folder'||action==='upload-file'){
   if(fs.existsSync(source))throw Error('An item with that name already exists');
   if(!fs.statSync(path.dirname(source)).isDirectory())throw Error('Parent folder does not exist');
   if(action==='upload-file'){
    if(typeof content!=='string'||content.length>3_500_000||content.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(content))throw Error('Upload must be a valid file up to 2.5 MB');
    const bytes=Buffer.from(content,'base64');if(bytes.length>2_500_000)throw Error('Upload must be at most 2.5 MB');
    fs.writeFileSync(source,bytes,{flag:'wx'});
    if(bytes.length<=80000&&!bytes.includes(0))recordFile?.(projectId,relative,null,bytes.toString('utf8'));
   }
   else if(action==='create-file'){fs.writeFileSync(source,'',{flag:'wx'});recordFile?.(projectId,relative,null,'');}
   else fs.mkdirSync(source);
  }else if(action==='rename'){
   if(typeof name!=='string'||name.includes('/'))throw Error('Enter a single name');
   partsOf(name);
   resultPath=[...relative.split('/').slice(0,-1),name].join('/');
   const destination=target(projectId,resultPath);
   if(!fs.existsSync(source))throw Error('Item not found');
   if(source===destination)return {path:relative};
   if(fs.existsSync(destination)&&!(process.platform==='win32'&&source.toLowerCase()===destination.toLowerCase()))throw Error('An item with that name already exists');
   fs.renameSync(source,destination);
  }else if(action==='delete'){
   const stat=fs.statSync(source);
   const before=stat.isFile()&&stat.size<=80000?fs.readFileSync(source):null;
   if(stat.isDirectory())fs.rmSync(source,{recursive:true});
   else fs.unlinkSync(source);
   if(before&&!before.includes(0))recordFile?.(projectId,relative,before.toString('utf8'),null);
  }else throw Error('Unknown file operation');
  broadcast?.('files.changed',{projectId,path:relative,newPath:resultPath,action});
  return {path:resultPath};
 }
 return {mutate};
}
