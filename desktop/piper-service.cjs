const {spawn}=require('node:child_process');
const {statSync}=require('node:fs');
const {createInterface}=require('node:readline');
const path=require('node:path');

const executable='piper-worker.exe';
const model='en_US-amy-low.onnx';

function checkPiperRuntime(directory){
 for(const name of [executable,model,model+'.json','_internal']){
  const entry=statSync(path.join(directory,name),{throwIfNoEntry:false});
  if(name==='_internal'?entry?.isDirectory():entry?.isFile()&&entry.size>0)continue;
  const error=Error('Piper runtime is incomplete. Missing or empty: '+name+' in '+directory);
  error.code='PIPER_RUNTIME_INCOMPLETE';
  error.asset=name;
  throw error;
 }
}

function createPiperService(directory,log=()=>{}){
 let child=null,serial=0,idle;
 const pending=new Map();
 function reset(error){
  clearTimeout(idle);const old=child;child=null;
  for(const request of pending.values()){clearTimeout(request.timer);request.reject(error);}
  pending.clear();old?.kill();
 }
 function stop(){reset(Error('Speech cancelled'));}
 function fail(proc,reason,message,details={}){
  if(child!==proc)return;
  log('piper.failed',{reason,...details});
  reset(Error(message));
 }
 function start(){
  try{checkPiperRuntime(directory);}
  catch(error){
   log('piper.failed',{reason:'runtime-unavailable',code:error.code,asset:error.asset});
   throw Error('The offline Piper voice files are missing or inaccessible. Install a Workbench build that includes Piper.');
  }
  const proc=spawn(path.join(directory,executable),[path.join(directory,model)],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  child=proc;
  proc.on('error',error=>fail(proc,'spawn','Piper could not start. Check the Workbench diagnostics and try again.',{code:error.code}));
  proc.on('close',(exitCode,signal)=>fail(proc,'exit','Piper stopped unexpectedly. Try Read Aloud again.',{exitCode,signal}));
  proc.stdin.on('error',error=>fail(proc,'stdin','Piper stopped receiving speech requests. Try Read Aloud again.',{code:error.code}));
  proc.stderr.resume();
  createInterface({input:proc.stdout}).on('line',line=>{
   if(child!==proc)return;
   let message;try{message=JSON.parse(line);}catch{return;}
   const request=pending.get(message.id);if(!request)return;
   pending.delete(message.id);clearTimeout(request.timer);
   if(message.error||typeof message.wav!=='string'){
    log('piper.failed',{reason:'synthesis'});
    request.reject(Error('Piper could not synthesize this passage.'));
   }else{const wav=Buffer.from(message.wav,'base64');log('piper.generated',{durationMs:Date.now()-request.start,bytes:wav.length});request.resolve(wav);}
   if(!pending.size){clearTimeout(idle);idle=setTimeout(stop,15000);idle.unref();}
  });
  return proc;
 }
 async function synthesize(text){
  if(typeof text!=='string'||!text.trim()||text.length>700)throw Error('Invalid speech segment');
  clearTimeout(idle);const proc=child||start(),id=++serial;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>fail(proc,'timeout','Piper took too long to respond. Try Read Aloud again.'),60000);timer.unref();
   pending.set(id,{resolve,reject,timer,start:Date.now()});
   proc.stdin.write(JSON.stringify({id,text})+'\n');
  });
 }
 return {synthesize,stop};
}
module.exports={checkPiperRuntime,createPiperService};
