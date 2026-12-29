const path=require('node:path');

let engine;
let queue=Promise.resolve();

function createNeuralSpeech(cacheDir){
 async function load(){
  if(!engine){
   engine=(async()=>{
    const {env}=await import('@huggingface/transformers');
    env.cacheDir=cacheDir;
    const {KokoroTTS}=await import('kokoro-js');
    return KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'cpu'});
   })().catch(error=>{engine=null;throw error;});
  }
  return engine;
 }
 return function synthesize(text){
  if(typeof text!=='string'||!text.trim()||text.length>700)throw Error('Invalid speech segment');
  // Serialize inference so multiple requests cannot compete for the model.
  const result=queue.then(async()=>{
   const tts=await load();
   const audio=await tts.generate(text,{voice:'af_heart',speed:1});
   return audio.toWav();
  });
  queue=result.catch(()=>{});
  return result;
 };
}
module.exports={createNeuralSpeech};
