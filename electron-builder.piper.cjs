const path=require('node:path');
const {checkPiperRuntime,createPiperService}=require('./desktop/piper-service.cjs');
const build=require('./package.json').build;
const runtime='.build-cache/piper-runtime';

module.exports={
 ...build,
 extraResources:[...build.extraResources||[],{from:runtime,to:'piper'}],
 beforePack({packager}){
  checkPiperRuntime(path.join(packager.projectDir,runtime));
 },
 async afterPack({appOutDir}){
  const speech=createPiperService(path.join(appOutDir,'resources','piper'));
  try{
   const wav=await speech.synthesize('This is a local read aloud test.');
   if(wav.length<=44||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE'){
    throw Error('Packaged Piper produced invalid WAV audio.');
   }
   console.log('Packaged Piper synthesized valid WAV audio.');
  }finally{
   speech.stop();
  }
 }
};
