const crypto=require('node:crypto');
const fs=require('node:fs');

const MAX_INSTALLER=1024*1024*1024;
function versionParts(value){
 if(typeof value!=='string'||!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(value))throw Error('Invalid release version');
 return value.split('.').map(Number);
}
function newerVersion(candidate,current){
 const a=versionParts(candidate),b=versionParts(current);
 for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];
 return false;
}
function feedUrl(value){
 const url=new URL(value);
 if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw Error('Update feed must be a plain HTTPS URL');
 return url;
}
function verificationKey(pem){
 const key=crypto.createPublicKey(pem);
 if(key.asymmetricKeyType!=='ed25519')throw Error('Update verification key must be Ed25519');
 return key;
}
function verifyManifest(envelope,config){
 const base=feedUrl(config.url),key=verificationKey(config.publicKey);
 if(!envelope||typeof envelope.payload!=='string'||typeof envelope.signature!=='string'||envelope.payload.length>12000||envelope.signature.length>100)throw Error('Invalid update manifest');
 const payload=Buffer.from(envelope.payload,'base64'),signature=Buffer.from(envelope.signature,'base64');
 if(signature.length!==64||!crypto.verify(null,payload,key,signature))throw Error('Update manifest signature is invalid');
 const data=JSON.parse(payload.toString('utf8'));
 versionParts(data.version);
 if(!/^[a-f0-9]{64}$/.test(data.sha256)||!Number.isSafeInteger(data.size)||data.size<1||data.size>MAX_INSTALLER||typeof data.url!=='string')throw Error('Invalid update details');
 const url=new URL(data.url,base);
 if(url.protocol!=='https:'||url.origin!==base.origin||url.username||url.password||url.hash||url.search||!url.pathname.toLowerCase().endsWith('.exe'))throw Error('Invalid installer URL');
 return {...data,url:url.href};
}
async function fileHash(file){
 const hash=crypto.createHash('sha256');let size=0;
 for await(const chunk of fs.createReadStream(file)){size+=chunk.length;hash.update(chunk);}
 return {size,sha256:hash.digest('hex')};
}
async function verifyFile(file,manifest){
 const result=await fileHash(file);
 if(result.size!==manifest.size||result.sha256!==manifest.sha256)throw Error('Installer integrity check failed');
}
async function downloadFile(response,file,manifest){
 if(!response.ok||!response.body)throw Error('Installer download failed');
 const handle=await fs.promises.open(file,'wx',0o600);const hash=crypto.createHash('sha256');let size=0;
 try{
  for await(const chunk of response.body){
   size+=chunk.length;if(size>manifest.size)throw Error('Installer exceeds signed size');
   hash.update(chunk);await handle.writeFile(chunk);
  }
  if(size!==manifest.size||hash.digest('hex')!==manifest.sha256)throw Error('Installer integrity check failed');
  await handle.sync();
 }finally{await handle.close();}
}
module.exports={versionParts,newerVersion,feedUrl,verificationKey,verifyManifest,verifyFile,fileHash,downloadFile};
