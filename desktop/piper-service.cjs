const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const path=require('node:path');

function createPiperService(directory,log){
 let child=null,serial=0,idle;
 const pending=new Map();
 function stop(){
  clearTimeout(idle);const old=child;child=null;
  for(const request of pending.values()){clearTimeout(request.timer);request.reject(Error('Speech cancelled'));}
  pending.clear();old?.kill();
 }
 function start(){
  const proc=spawn(path.join(directory,'piper-worker.exe'),[path.join(directory,'en_US-amy-low.onnx')],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  child=proc;
  const fail=()=>{if(child!==proc)return;child=null;clearTimeout(idle);for(const r of pending.values()){clearTimeout(r.timer);r.reject(Error('Piper speech process stopped'));}pending.clear();};
  proc.on('error',fail);proc.on('exit',fail);proc.stdin.on('error',fail);proc.stderr.resume();
  createInterface({input:proc.stdout}).on('line',line=>{
   let message;try{message=JSON.parse(line);}catch{return;}
   const request=pending.get(message.id);if(!request)return;
   pending.delete(message.id);clearTimeout(request.timer);
   if(message.error)request.reject(Error('Piper synthesis failed'));else{const wav=Buffer.from(message.wav,'base64');log('piper.generated',{durationMs:Date.now()-request.start,bytes:wav.length});request.resolve(wav);}
   if(!pending.size){clearTimeout(idle);idle=setTimeout(stop,15000);idle.unref();}
  });
  return proc;
 }
 function synthesize(text){
  if(typeof text!=='string'||!text.trim()||text.length>700)return Promise.reject(Error('Invalid speech segment'));
  clearTimeout(idle);const proc=child||start(),id=++serial;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>stop(),60000);timer.unref();
   pending.set(id,{resolve,reject,timer,start:Date.now()});
   proc.stdin.write(JSON.stringify({id,text})+'\n');
  });
 }
 return {synthesize,stop};
}
module.exports={createPiperService};
