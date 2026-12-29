const {Worker,isMainThread,workerData}=require('node:worker_threads');
const fs=require('node:fs');
const path=require('node:path');

function record(dir,event,metrics={}){
 try{
  fs.mkdirSync(dir,{recursive:true});
  const file=path.join(dir,'events.jsonl');
  if(fs.existsSync(file)&&fs.statSync(file).size>2*1024*1024){
   const previous=path.join(dir,'events.previous.jsonl');
   fs.rmSync(previous,{force:true});fs.renameSync(file,previous);
  }
  fs.appendFileSync(file,JSON.stringify({time:new Date().toISOString(),event,...metrics})+'\n');
 }catch{}
}

if(!isMainThread&&workerData?.diagnostics){
 const heartbeat=new Int32Array(workerData.heartbeat),dir=workerData.dir;
 let last=Atomics.load(heartbeat,0),changed=Date.now(),reported=false;
 setInterval(()=>{
  const current=Atomics.load(heartbeat,0);
  if(current!==last){last=current;changed=Date.now();if(reported)record(dir,'main.recovered');reported=false;}
  else if(!reported&&Date.now()-changed>10000){record(dir,'main.heartbeat_missing',{durationMs:Date.now()-changed});reported=true;}
 },2000);
}else if(isMainThread){
 exports.startDiagnostics=function(app){
  const dir=path.join(app.getPath('userData'),'diagnostics');
  const log=(event,metrics)=>record(dir,event,metrics);
  const heartbeat=new SharedArrayBuffer(4),counter=new Int32Array(heartbeat);
  let worker;
  try{worker=new Worker(__filename,{workerData:{diagnostics:true,dir,heartbeat}});worker.on('error',()=>log('watchdog.error'));worker.unref();}catch{log('watchdog.error');}
  let last=Date.now(),sample=last,cpu=process.cpuUsage();
  const timer=setInterval(()=>{
   Atomics.add(counter,0,1);
   const now=Date.now();
   if(now-last>3000)log('main.event_loop_delay',{delayMs:now-last-1000});
   if(now-sample>=10000){const usage=process.cpuUsage(cpu),memory=process.memoryUsage();log('main.resources',{rssBytes:memory.rss,heapUsedBytes:memory.heapUsed,cpuUserUs:usage.user,cpuSystemUs:usage.system,intervalMs:now-sample});sample=now;cpu=process.cpuUsage();}
   last=now;
  },1000);timer.unref();
  globalThis.workbenchDiagnostic=(event,metrics)=>{if(metrics.durationMs>=100)log(event,metrics);};
  log('app.start',{version:app.getVersion()});
  app.on('will-quit',()=>{clearInterval(timer);if(worker)void worker.terminate();});
  return {dir,log};
 };
}
