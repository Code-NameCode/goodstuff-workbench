import fs from 'node:fs';
import path from 'node:path';
import {randomInt,randomUUID} from 'node:crypto';

const maxBytes=10_000_000;
const types={
 'image/png':{ext:'.png',matches:b=>b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'},
 'image/jpeg':{ext:'.jpg',matches:b=>b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255},
 'image/webp':{ext:'.webp',matches:b=>b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'},
 'image/gif':{ext:'.gif',matches:b=>['GIF87a','GIF89a'].includes(b.toString('ascii',0,6))}
};
export class ImageRequestError extends Error{
 constructor(message,status=400,retryAfter){super(message);this.status=status;this.retryAfter=retryAfter;}
}
export function createPollinationsImages({fetchImage=fetch,clock=Date.now}={}){
 let nextAllowed=0,inFlight=false;
 async function generate(value,signal){
  const prompt=typeof value==='string'?value.trim():'';
  if(!prompt||prompt.length>1000)throw new ImageRequestError('Enter an image description of up to 1,000 characters.');
  const remaining=Math.ceil((nextAllowed-clock())/1000);
  if(inFlight||remaining>0)throw new ImageRequestError('Pollinations allows one image every 45 seconds. Try again shortly.',429,Math.max(1,remaining));
  nextAllowed=clock()+45000;inFlight=true;
  try{
   const url=new URL('https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt));
   url.searchParams.set('width','768');url.searchParams.set('height','768');url.searchParams.set('seed',String(randomInt(1,2147483647)));
   const timeout=AbortSignal.timeout(120000);
   const response=await fetchImage(url,{signal:signal?AbortSignal.any([signal,timeout]):timeout,redirect:'error',headers:{Accept:'image/png,image/jpeg,image/webp,image/gif'}});
   if(response.status===429){
    const seconds=Number(response.headers.get('retry-after'));
    if(Number.isFinite(seconds)&&seconds>0)nextAllowed=Math.max(nextAllowed,clock()+seconds*1000);
    throw new ImageRequestError('Pollinations rate limit reached. Try again later.',429,Math.max(1,Math.ceil((nextAllowed-clock())/1000)));
   }
   if(!response.ok)throw new ImageRequestError('Pollinations could not generate the image. Try again later.',502);
   const mime=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),type=types[mime];
   if(!type||Number(response.headers.get('content-length'))>maxBytes)throw new ImageRequestError('Pollinations returned an unsupported or oversized image.',502);
   const chunks=[];let size=0;
   for await(const chunk of response.body){
    size+=chunk.length;if(size>maxBytes){await response.body.cancel().catch(()=>{});throw new ImageRequestError('The generated image exceeds 10 MB.',502);}
    chunks.push(Buffer.from(chunk));
   }
   const bytes=Buffer.concat(chunks);
   if(!type.matches(bytes))throw new ImageRequestError('Pollinations returned an invalid image.',502);
   return {bytes,extension:type.ext,mime};
  }catch(error){
   if(error instanceof ImageRequestError)throw error;
   if(signal?.aborted)throw new ImageRequestError('Image generation cancelled.',499);
   throw new ImageRequestError('Could not reach Pollinations or the request timed out.',502);
  }finally{inFlight=false;}
 }
 return {generate};
}

// Never follow a project-controlled symlink out of the selected project.
export function saveProjectImage(projectPath,bytes,extension){
 if(!['.png','.jpg','.webp','.gif'].includes(extension))throw Error('Invalid image extension.');
 const root=fs.realpathSync(projectPath),dir=path.join(root,'generated-images');
 try{fs.mkdirSync(dir);}catch(error){if(error.code!=='EEXIST')throw error;}
 if(!fs.lstatSync(dir).isDirectory()||fs.realpathSync(dir)!==dir)throw Error('The generated-images folder is not a safe project directory.');
 const name=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID()+extension;
 fs.writeFileSync(path.join(dir,name),bytes,{flag:'wx'});
 return 'generated-images/'+name;
}
