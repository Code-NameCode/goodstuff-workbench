import fs from 'node:fs';
import path from 'node:path';

// A simple Windows Node shim can be launched directly so the process handle
// belongs to the actual CLI and cancellation also works without taskkill.
export function directNodeShim(executable){
 if(process.platform!=='win32'||! /\.cmd$/i.test(executable))return null;
 try{
  const source=fs.readFileSync(executable,'utf8').trim();
  const match=source.match(/^@?"([^"\r\n]*[\\/]node(?:\.exe)?)"\s+"%~dp0[\\/]*([^"\r\n]+\.(?:c|m)?js)"\s+%\*$/i);
  if(!match||!fs.existsSync(match[1]))return null;
  const script=path.resolve(path.dirname(executable),match[2]);
  if(!fs.statSync(script).isFile())return null;
  return {executable:match[1],args:[script]};
 }catch{return null;}
}
