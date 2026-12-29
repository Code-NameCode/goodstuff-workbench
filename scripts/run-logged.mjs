import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {finished} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const allowed=new Set(['build','build:standalone','build:windows','build:android','package','test']);
const task=process.argv[2]||'build';
if(task==='--help'){
  console.log('Usage: npm run build:logged -- <'+[...allowed].join('|')+'>');
}else if(!allowed.has(task)||process.argv.length>3||!process.env.npm_execpath){
  console.error('Run through npm with a supported task. Use npm run build:logged -- --help for options.');
  process.exitCode=1;
}else{
  const dir=path.join(root,'.build-cache','logs');
  fs.mkdirSync(dir,{recursive:true});
  const stamp=new Date().toISOString().replaceAll(':','-');
  const file=path.join(dir,stamp+'-'+task.replaceAll(':','-')+'-'+randomUUID().slice(0,8)+'.log');
  const log=fs.createWriteStream(file,{flags:'wx'});
  const child=spawn(process.execPath,[process.env.npm_execpath,'run',task],{cwd:root,stdio:['inherit','pipe','pipe']});
  child.stdout.on('data',chunk=>{process.stdout.write(chunk);log.write(chunk);});
  child.stderr.on('data',chunk=>{process.stderr.write(chunk);log.write(chunk);});
  let failed=false;
  child.on('error',error=>{failed=true;console.error(error.message);});
  child.on('close',async code=>{
    log.end();
    try{await finished(log);}catch(error){failed=true;console.error('Log write failed:',error.message);}
    console.log('Log saved to '+file);
    process.exitCode=failed?1:(code??1);
  });
  log.on('error',error=>{failed=true;console.error('Log write failed:',error.message);});
}
