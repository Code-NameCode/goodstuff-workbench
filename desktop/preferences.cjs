const fs=require('node:fs');
const path=require('node:path');

const loginFlag='--workbench-login';
const defaults={startInTray:false,notifications:true,modelNotifications:true,researchNotifications:true,automaticUpdates:true};

function createDesktopPreferences(app,log){
 const file=path.join(app.getPath('userData'),'workbench-desktop-settings.json');
 const loginSupported=process.platform==='win32'&&app.isPackaged;
 const loginOptions={path:process.execPath,args:[loginFlag]};
 let preferences={...defaults};
 try{
  if(fs.existsSync(file)){
   const saved=JSON.parse(fs.readFileSync(file,'utf8'));
   for(const key of Object.keys(defaults))if(typeof saved?.[key]==='boolean')preferences[key]=saved[key];
  }
 }catch(error){log('desktop.settings.read',{message:error.message});}

 function loginEnabled(){
  if(!loginSupported)return false;
  const login=app.getLoginItemSettings(loginOptions);
  return login.openAtLogin&&login.executableWillLaunchAtLogin;
 }
 function get(){return {...preferences,loginSupported,launchAtLogin:loginEnabled()};}
 function set(key,value){
  if(typeof value!=='boolean')throw Error('Invalid desktop setting');
  if(key==='launchAtLogin'){
   if(!loginSupported)throw Error('Windows sign-in startup requires the installed desktop app');
   app.setLoginItemSettings({...loginOptions,openAtLogin:value,enabled:value});
   const result=get();
   if(result.launchAtLogin!==value)throw Error('Windows did not apply the startup setting');
   return result;
  }
  if(!Object.hasOwn(defaults,key))throw Error('Unknown desktop setting');
  const next={...preferences,[key]:value};
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});
  fs.renameSync(file+'.tmp',file);
  preferences=next;
  return get();
 }
 return {get,set,startsInTray:argv=>loginSupported&&argv.includes(loginFlag)&&preferences.startInTray,
  allowsNotification:kind=>preferences.notifications&&(kind==='model'?preferences.modelNotifications:kind==='research'&&preferences.researchNotifications)};
}

module.exports={createDesktopPreferences,loginFlag};
