const recoveryKey='wb-profile-restore-recovery';
function allowed(key,local){
 if(key===recoveryKey||key==='wb-reload-page')return false;
 if(local)return key.startsWith('wb-standalone-')||key==='wb-themes-v1';
 return (key.startsWith('wb-')&&!key.startsWith('wb-standalone-'))||key==='goodstuff-readme-theme';
}
export function readPreferences(local=false){
 const result={};
 for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(allowed(key,local))result[key]=localStorage.getItem(key);}
 return result;
}
export function applyPreferences(values,local=false){
 if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Invalid profile preferences');
 const entries=Object.entries(values);
 if(entries.some(([key,value])=>!allowed(key,local)||typeof value!=='string'))throw Error('Invalid profile preferences');
 const old=readPreferences(local);
 function replace(next){
  for(const key of Object.keys(readPreferences(local)))localStorage.removeItem(key);
  for(const [key,value] of Object.entries(next))localStorage.setItem(key,value);
 }
 try{replace(values);}catch(error){replace(old);throw error;}
}
const encoder=new TextEncoder();
const marker=encoder.encode('WBLOCAL1');
async function localKey(password,salt){
 if(password.length<12||password.length>1024)throw Error('Use a password of at least 12 characters.');
 const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function exportLocal(password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await localKey(password,salt);
 const contents=encoder.encode(JSON.stringify({version:1,created:new Date().toISOString(),preferences:readPreferences(true)}));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,contents);
 return new Blob([marker,salt,iv,encrypted],{type:'application/octet-stream'});
}
export async function previewLocal(file,password){
 if(file.size>30*1024*1024)throw Error('Standalone backup is too large');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(!marker.every((v,i)=>bytes[i]===v)||bytes.length<52)throw Error('This is not a standalone backup');
 const key=await localKey(password,bytes.slice(8,24));
 let result;
 try{result=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36)},key,bytes.slice(36))));}
 catch{throw Error('Incorrect password or damaged backup');}
 if(result.version!==1||!result.preferences||Object.entries(result.preferences).some(([key,value])=>!allowed(key,true)||typeof value!=='string'))throw Error('Invalid backup');
 return result;
}
export async function saveLocalBackup(blob){
 if(window.GoodstuffDevice?.saveLocalProfileBackup){
  const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
  window.GoodstuffDevice.saveLocalProfileBackup(encoded);return;
 }
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Workbench-device-profile.wbp';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
