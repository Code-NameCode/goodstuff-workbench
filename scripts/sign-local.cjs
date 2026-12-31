const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const path=require('node:path');
module.exports=async function sign(configuration){
 const thumbprint=process.env.GOODSTUFF_SIGN_THUMBPRINT;
 if(!/^[a-fA-F0-9]{40}$/.test(thumbprint||''))throw Error('Set GOODSTUFF_SIGN_THUMBPRINT to the local code-signing certificate thumbprint.');
 // PowerShell 7 can pass incompatible module paths to Windows PowerShell 5.
 const env={...process.env};for(const key of Object.keys(env))if(key.toLowerCase()==='psmodulepath')delete env[key];
 env.PSModulePath=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','Modules');
 await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(__dirname,'sign-local-file.ps1'),'-File',configuration.path,'-Thumbprint',thumbprint],{windowsHide:true,env});
};
