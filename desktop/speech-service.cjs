const path=require('node:path');
function createSpeechService(utilityProcess,cacheDir,log){
 let child=null,serial=0,idle;
 const pending=new Map();
 function stop(){
  clearTimeout(idle);
  const current=child;child=null;
  for(const request of pending.values())request.reject(Error('Speech cancelled'));
  pending.clear();current?.kill();
 }
 function start(){
  const process=utilityProcess.fork(path.join(__dirname,'speech-worker.cjs'),[],{serviceName:'Goodstuff speech'});
  child=process;
  process.on('message',message=>{
   const request=pending.get(message.id);if(!request)return;
   pending.delete(message.id);
   if(message.error)request.reject(Error(message.error));else request.resolve(Buffer.from(message.wav));
   if(!pending.size){clearTimeout(idle);idle=setTimeout(stop,30000);idle.unref();}
  });
  process.on('exit',code=>{
   if(child!==process)return;
   child=null;clearTimeout(idle);log('speech.exit',{exitCode:code});
   for(const request of pending.values())request.reject(Error('Speech process stopped'));
   pending.clear();
  });
  return process;
 }
 function synthesize(text){
  if(typeof text!=='string'||!text.trim()||text.length>700)return Promise.reject(Error('Invalid speech segment'));
  clearTimeout(idle);
  const process=child||start(),id=++serial,started=Date.now();
  return new Promise((resolve,reject)=>{
   pending.set(id,{resolve:wav=>{log('speech.generated',{durationMs:Date.now()-started,bytes:wav.length});resolve(wav);},reject});
   try{process.postMessage({id,text,cacheDir});}catch(error){pending.delete(id);reject(error);}
  });
 }
 return {synthesize,stop};
}
module.exports={createSpeechService};
