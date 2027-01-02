// Run after building. Pass a packaged executable to test its bundled Piper runtime.
import {_electron as electron} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-speech-'));
const packagedExecutable=process.argv[2];
const executablePath=packagedExecutable?path.resolve(packagedExecutable):path.join(root,'node_modules','electron','dist',process.platform==='win32'?'electron.exe':process.platform==='darwin'?'Electron.app/Contents/MacOS/Electron':'electron');
let app;
try{
 app=await electron.launch({executablePath,args:[...(packagedExecutable?[]:[root]),'--user-data-dir='+data,...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless']:[])],env:{...process.env,WORKBENCH_DATA:data,WORKBENCH_PORT:'0'},timeout:60000});
 const page=await app.firstWindow();
 const result=await page.evaluate(async()=>{
  const cancelled=window.workbenchDesktop.synthesizeSpeech('This request will be cancelled.').catch(error=>error.message);
  window.workbenchDesktop.stopSpeaking();
  if(!String(await cancelled).includes('Speech cancelled'))throw Error('Piper request did not cancel');
  const wav=await window.workbenchDesktop.synthesizeSpeech('Hello there. This is a natural voice test. How does it sound?');
  const bytes=new Uint8Array(wav);
  const header=String.fromCharCode(...bytes.slice(0,4));
  const blob=new Blob([wav],{type:'audio/wav'});
  const audio=new Audio(URL.createObjectURL(blob));
  await audio.play();
  for(let i=0;i<50&&audio.currentTime===0;i++)await new Promise(resolve=>setTimeout(resolve,100));
  const context=new OfflineAudioContext(1,24000,24000);
  const decoded=await context.decodeAudioData(await blob.arrayBuffer());
  const result={header,bytes:bytes.length,duration:audio.duration,playing:!audio.paused,currentTime:audio.currentTime,decodedFrames:decoded.length};
  audio.pause();URL.revokeObjectURL(audio.src);
  return result;
 });
 assert.equal(result.header,'RIFF');
 assert.ok(result.bytes>10000&&result.duration>0&&result.playing&&result.decodedFrames>0,JSON.stringify(result));
 console.log('Electron neural playback verified',result);
}finally{
 await app?.close();
 fs.rmSync(data,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
