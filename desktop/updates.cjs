const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {newerVersion,feedUrl,verificationKey,verifyManifest,verifyFile,downloadFile}=require('./update-security.cjs');

function createUpdates({config,version,directory,fetcher=fetch,onChange=()=>{}}){
 const installer=path.join(directory,'installer.exe'),receipt=path.join(directory,'manifest.json');
 let configured=false,enabled=true,timer,startTimer,checking,controller;
 let state={configured:false,enabled,version,status:'unavailable',message:'An HTTPS update feed and verification key have not been configured.'};
 function publish(patch){state={...state,...patch};onChange({...state});return {...state};}
 try{
  if(config?.url&&config?.publicKey){feedUrl(config.url);verificationKey(config.publicKey);configured=true;}
 }catch(error){state.message=error.message;}
 if(configured){
  state={configured:true,enabled,version,status:'idle',message:'Ready to check for updates.'};
  try{
   const envelope=JSON.parse(fs.readFileSync(receipt,'utf8')),manifest=verifyManifest(envelope,config);
   if(fs.existsSync(installer)&&newerVersion(manifest.version,version))state={...state,status:'downloaded',availableVersion:manifest.version,message:'Update downloaded and ready to install.'};
  }catch{}
 }
 async function readManifest(signal){
  const response=await fetcher(config.url,{redirect:'error',signal,cache:'no-store'});
  if(!response.ok||!response.body)throw Error('Update feed is unavailable');
  const chunks=[];let size=0;
  for await(const chunk of response.body){size+=chunk.length;if(size>16384)throw Error('Update manifest is too large');chunks.push(Buffer.from(chunk));}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }
 async function check(){
  if(!configured)return {...state};
  if(checking)return checking;
  controller=new AbortController();const current=controller;
  checking=(async()=>{
   let part;
   try{
    publish({status:'checking',message:'Checking for updates…'});
    const envelope=await readManifest(AbortSignal.any([current.signal,AbortSignal.timeout(30000)]));
    const manifest=verifyManifest(envelope,config);
    if(!newerVersion(manifest.version,version))return publish({status:'current',availableVersion:null,message:'You have the latest version.'});
    try{
     const previous=JSON.parse(await fs.promises.readFile(receipt,'utf8'));
     const old=verifyManifest(previous,config);
     if(old.version===manifest.version&&old.sha256===manifest.sha256){await verifyFile(installer,manifest);return publish({status:'downloaded',availableVersion:manifest.version,message:'Update downloaded and ready to install.'});}
    }catch{}
    await fs.promises.mkdir(directory,{recursive:true});
    part=path.join(directory,randomUUID()+'.part');
    publish({status:'downloading',availableVersion:manifest.version,message:'Downloading update…'});
    const response=await fetcher(manifest.url,{redirect:'error',signal:AbortSignal.any([current.signal,AbortSignal.timeout(30*60*1000)])});
    await downloadFile(response,part,manifest);
    // Remove the old receipt before replacing the installer. An interrupted download cannot be installed.
    await fs.promises.rm(receipt,{force:true});
    await fs.promises.rename(part,installer);part=null;
    const tempReceipt=receipt+'.tmp';await fs.promises.writeFile(tempReceipt,JSON.stringify(envelope),{mode:0o600});await fs.promises.rename(tempReceipt,receipt);
    return publish({status:'downloaded',availableVersion:manifest.version,message:'Update downloaded and ready to install.'});
   }catch(error){
    return publish({status:'error',message:current.signal.aborted?'Update check stopped.':String(error.message||'Update failed').slice(0,200)});
   }finally{if(part)await fs.promises.rm(part,{force:true}).catch(()=>{});}
  })();
  try{return await checking;}finally{checking=null;controller=null;}
 }
 async function installFile(){
  if(!configured||checking)throw Error('No verified update is ready');
  const envelope=JSON.parse(await fs.promises.readFile(receipt,'utf8')),manifest=verifyManifest(envelope,config);
  if(!newerVersion(manifest.version,version))throw Error('Update is not newer than this version');
  await verifyFile(installer,manifest);return installer;
 }
 function schedule(){
  clearTimeout(startTimer);clearInterval(timer);
  if(configured&&enabled){startTimer=setTimeout(()=>void check(),15000);timer=setInterval(()=>void check(),6*60*60*1000);startTimer.unref?.();timer.unref?.();}
 }
 function setEnabled(value){enabled=!!value;publish({enabled});if(!enabled)controller?.abort();schedule();}
 function stop(){clearTimeout(startTimer);clearInterval(timer);controller?.abort();}
 return {get:()=>({...state}),check,installFile,setEnabled,stop,schedule};
}
module.exports={createUpdates};
