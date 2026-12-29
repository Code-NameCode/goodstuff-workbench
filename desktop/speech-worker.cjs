const {createNeuralSpeech}=require('./neural-speech.cjs');
let synthesize;
process.parentPort.on('message',async({data})=>{
 try{
  synthesize??=createNeuralSpeech(data.cacheDir);
  const wav=await synthesize(data.text);
  process.parentPort.postMessage({id:data.id,wav});
 }catch(error){process.parentPort.postMessage({id:data.id,error:error.message||'Speech failed'});}
});
