const vaultStorageKey='wb-standalone-connections';
function encode(bytes){
 const values=new Uint8Array(bytes);
 let binary='';
 for(let offset=0;offset<values.length;offset+=8192)binary+=String.fromCharCode(...values.subarray(offset,offset+8192));
 return btoa(binary);
}
const decode=encoded=>Uint8Array.from(atob(encoded),value=>value.charCodeAt(0));
const encoder=new TextEncoder();

async function derive(password,salt){
 const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}

export function vaultExists(){return localStorage.getItem(vaultStorageKey)!==null;}

export async function createVault(password){
 if(password.length<12)throw Error('Use a passphrase of at least 12 characters.');
 const salt=crypto.getRandomValues(new Uint8Array(16));
 return {salt,key:await derive(password,salt)};
}

export async function saveVault(vault,connections){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const contents=encoder.encode(JSON.stringify(connections));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},vault.key,contents);
 localStorage.setItem(vaultStorageKey,JSON.stringify({version:1,salt:encode(vault.salt),iv:encode(iv),ciphertext:encode(ciphertext)}));
}

export async function unlockVault(password){
 try{
  const stored=JSON.parse(localStorage.getItem(vaultStorageKey));
  if(stored?.version!==1)throw Error();
  const salt=decode(stored.salt);
  const key=await derive(password,salt);
  const contents=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(stored.iv)},key,decode(stored.ciphertext));
  const connections=JSON.parse(new TextDecoder().decode(contents));
  if(!Array.isArray(connections))throw Error();
  return {vault:{key,salt},connections};
 }catch{throw Error('Could not unlock the saved connections. Check the passphrase.');}
}

export function removeVault(){localStorage.removeItem(vaultStorageKey);}
