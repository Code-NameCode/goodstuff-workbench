import {generateKeyPairSync} from 'node:crypto';
import {mkdir,writeFile,realpath} from 'node:fs/promises';
import path from 'node:path';

const destination=process.argv[2];
if(!destination||!path.isAbsolute(destination))throw Error('Pass an absolute private-key path outside the repository.');
const parent=path.dirname(destination);
await mkdir(parent,{recursive:true,mode:0o700});
const root=await realpath(process.cwd()),resolved=path.join(await realpath(parent),path.basename(destination));
const relative=path.relative(root,resolved);
if(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))throw Error('The private key must be outside the repository.');
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
await writeFile(resolved,privateKey.export({format:'pem',type:'pkcs8'}),{flag:'wx',mode:0o600});
console.log(publicKey.export({format:'pem',type:'spki'}).toString());
