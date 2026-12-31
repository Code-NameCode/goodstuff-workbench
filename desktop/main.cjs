const {spawn,execFile}=require('node:child_process');
const {writeFile}=require('node:fs/promises');
const fs=require('node:fs');
const electron = require('electron');
const {app,ipcMain,WebContentsView,BrowserWindow,shell,safeStorage,Menu,dialog,Tray,clipboard,Notification} = electron;
const path=require('node:path');
const existingUserData=app.getPath('userData');
app.setName('Goodstuff-Work');
if(process.platform==='win32')app.setAppUserModelId('local.workbench.agent');
app.setPath('userData',existingUserData);
const {createPiperService}=require('./piper-service.cjs');
const {startDiagnostics}=require('./diagnostics.cjs');
const {createDesktopPreferences,loginFlag}=require('./preferences.cjs');
const {createUpdates}=require('./updates.cjs');
let win,server,desktopOrigin,tray,quitting=false,mobileUrl='',mobileError='';
let manualLaunchRequested=false,notificationTarget=null;
const tailscalePath=process.platform==='win32'?'C:\\Program Files\\Tailscale\\tailscale.exe':'tailscale';
function tailscale(args){return new Promise((resolve,reject)=>execFile(tailscalePath,args,{windowsHide:true,timeout:15000},(error,stdout)=>error?reject(error):resolve(stdout)));}
function updateTray(){
 if(!tray)return;
 tray.setContextMenu(Menu.buildFromTemplate([
  {label:'Open Goodstuff-Work',click:()=>{win?.show();win?.focus();}},
  {label:'Pair a phone',click:()=>{win?.show();win?.focus();win?.webContents.send('mobile:pair');}},
  {label:mobileUrl?'Copy desktop URL':'Mobile connection unavailable',enabled:!!mobileUrl,click:()=>clipboard.writeText(mobileUrl)},
  {label:'Retry Tailscale connection',click:()=>void startMobileServe()},
  ...(mobileError?[{label:'Tailscale: '+mobileError.slice(0,70),enabled:false}]:[]),
  {type:'separator'},
  {label:'Quit Goodstuff-Work',click:()=>{quitting=true;app.quit();}}
 ]));
}
async function startMobileServe(){
 try{
  const status=JSON.parse(await tailscale(['status','--json']));
  if(status.BackendState!=='Running'||!status.Self?.DNSName)throw Error('Connect Tailscale on this computer first.');
  const host=status.Self.DNSName.replace(/\.$/,'');
  const target='http://127.0.0.1:'+server.address().port;
  let current={};try{current=JSON.parse(await tailscale(['serve','status','--json']));}catch{}
  if(current.Web?.[host+':8443']?.Handlers?.['/']?.Proxy!==target)
   await tailscale(['serve','--bg','--https=8443','--yes',target]);
  mobileUrl='https://'+host+':8443/';mobileError='';
 }catch(error){mobileUrl='';mobileError=error.message||'Connection failed';}
 updateTray();
}
const views=new Map();
const viewportSignatures=new WeakMap();
const deviceSizes={desktop:{width:1280,height:800},tablet:{width:768,height:1024},mobile:{width:390,height:844}};
function applyViewport(view,mode,width,height){
 const preset=deviceSizes[mode];
 if(!preset||width<1||height<1){
  if(viewportSignatures.has(view)){view.webContents.disableDeviceEmulation();viewportSignatures.delete(view);}
  return;
 }
 const scale=Math.min(1,width/preset.width);
 const viewSize={width:preset.width,height:preset.height};
 const signature=mode+':'+viewSize.width+'x'+viewSize.height+':'+scale;
 if(viewportSignatures.get(view)===signature)return;
 view.webContents.enableDeviceEmulation({
  screenPosition:'desktop',screenSize:preset,viewPosition:{x:0,y:0},
  deviceScaleFactor:1,viewSize,scale
 });
 viewportSignatures.set(view,signature);
}
let active=null;
function validUrl(raw){try{const u=new URL(raw);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}}
async function capture(view,id,point=null){
 const position=JSON.stringify(point);
 const result=await view.webContents.executeJavaScript(`(()=>{const p=${position},sel=window.getSelection();let el=p?document.elementFromPoint(p.x,p.y):sel?.anchorNode?.parentElement;
 if(!el||el.closest('input,textarea,[contenteditable],select'))el=null;
 const selector=el?(()=>{let n=el,a=[];while(n&&n.nodeType===1&&a.length<8){let i=1,s=n;while((s=s.previousElementSibling))if(s.tagName===n.tagName)i++;a.unshift(n.localName+':nth-of-type('+i+')');n=n.parentElement;}return a.join(' > ');})():'';
 const selected=el?String(sel||'').trim():'';
 const text=selected||(el?.innerText||'').trim();
 return {url:location.href,title:document.title||location.href,selector,text:text.slice(0,60000)};})()`,true);
 if(!result.text)throw Error('Select visible text or right-click an element first. Form fields are excluded.');
 return {...result,tabId:id};
}
function getView(id){
 if(!/^[a-zA-Z0-9-]{1,80}$/.test(id))throw Error('Invalid browser tab');
 if(views.has(id))return views.get(id);
 const view=new WebContentsView({webPreferences:{partition:'persist:workbench-browser',sandbox:true,contextIsolation:true,nodeIntegration:false}});
 view.webContents.setWindowOpenHandler(({url})=>{const u=validUrl(url);if(u)view.webContents.loadURL(u);return {action:'deny'};});
 view.webContents.on('will-navigate',(e,url)=>{if(!validUrl(url))e.preventDefault();});
 view.webContents.on('context-menu',(_e,p)=>{
  Menu.buildFromTemplate([{label:'Send to Agent',click:async()=>{try{const r=await capture(view,id,{x:p.x,y:p.y});win?.webContents.send('browser:reference',{...r,attach:true});}catch(e){win?.webContents.send('browser:reference-error',e.message);}}},{label:'Copy selection',role:'copy',enabled:!!p.selectionText}]).popup({window:win});
 });
 view.webContents.on('before-input-event',(e,input)=>{if(input.type==='keyDown'&&(input.control||input.meta)&&input.key.toLowerCase()==='k'){e.preventDefault();win?.webContents.send('palette:open');}});
 views.set(id,view);return view;
}
function hide(){if(active&&win&&!win.isDestroyed()){win.contentView.removeChildView(active);active=null;}}
function trusted(e){return e.sender===win?.webContents;}
let speechProcess;
function stopSpeech(){
 const current=speechProcess;
 speechProcess=null;
 if(current&&!current.killed)current.kill();
}
function speakText(text){
 stopSpeech();
 if(typeof text!=='string'||!text.trim())return Promise.resolve();
 const script=[
  'Add-Type -AssemblyName System.Speech',
  '$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer',
  '$words = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()))',
  '$voice.Rate = -1',
  'try { $voice.Speak($words) } finally { $voice.Dispose() }'
 ].join('; ');
 return new Promise((resolve,reject)=>{
  const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','ignore','ignore']});
  speechProcess=child;
  child.once('error',reject);
  child.once('close',code=>{
   if(speechProcess!==child){resolve();return;}
   speechProcess=null;
   if(code===0)resolve();else reject(Error('Windows speech failed'));
  });
  child.stdin.on('error',()=>{});
  child.stdin.end(Buffer.from(text.slice(0,120000),'utf8').toString('base64'));
 });
}
async function create(){
 const diagnostics=startDiagnostics(app);
 const preferences=createDesktopPreferences(app,diagnostics.log);
 const updates=process.platform==='win32'&&app.isPackaged?createUpdates({
  config:require('./update-feed.json'),version:app.getVersion(),directory:path.join(app.getPath('userData'),'updates'),
  onChange:state=>{if(state.status==='downloaded'&&Notification.isSupported()&&preferences.get().notifications){
   const notice=new Notification({title:'Goodstuff-Work update ready',body:'Open Settings → Desktop to install the update.'});
   notice.once('click',()=>{win?.show();win?.focus();});notice.show();
  }}
 }):null;
 if(updates){updates.setEnabled(preferences.get().automaticUpdates);app.on('before-quit',()=>updates.stop());}
 const notices=new Set();
 globalThis.workbenchCompletion=({kind,id,projectId,title})=>{
  if(process.platform!=='win32'||quitting||!preferences.allowsNotification(kind)||!Notification.isSupported())return;
  const notification=new Notification({title,body:kind==='research'?'Open the report in Goodstuff Work.':'Open the conversation in Goodstuff Work.'});
  notices.add(notification);
  notification.once('click',()=>{
   notificationTarget={kind,id,projectId};
   win?.show();win?.focus();win?.webContents.send('completion:open');
  });
  notification.once('close',()=>notices.delete(notification));
  notification.once('failed',(_event,error)=>{notices.delete(notification);diagnostics.log('notification.failed',{message:error});});
  notification.show();
  if(notices.size>32){const oldest=notices.values().next().value;notices.delete(oldest);oldest.close();}
 };
 electron.crashReporter.start({uploadToServer:false,submitURL:'',compress:true});
 app.on('child-process-gone',(_event,details)=>diagnostics.log('process.gone',{type:details.type,reason:details.reason,exitCode:details.exitCode}));
 const speech=createPiperService(app.isPackaged?path.join(process.resourcesPath,'piper'):path.join(__dirname,'..','.build-cache','piper-runtime'),diagnostics.log);
 app.on('before-quit',speech.stop);
 ipcMain.on('speech:stop',event=>{if(trusted(event)){speech.stop();stopSpeech();}});
 ipcMain.handle('speech:synthesize',(event,text)=>{
  if(!trusted(event))throw Error('Access denied');
  return speech.synthesize(text);
 });
 if(safeStorage.isEncryptionAvailable() && (process.platform!=='linux'||safeStorage.getSelectedStorageBackend()!=='basic_text'))globalThis.workbenchSecretStorage={
  encrypt:s=>safeStorage.encryptString(s),decrypt:b=>safeStorage.decryptString(b)
 };
 const workSessionFile=path.join(app.getPath('userData'),'work-auth.enc');
 ipcMain.handle('work-auth:read',event=>{
  if(!trusted(event))throw Error('Access denied');
  if(!fs.existsSync(workSessionFile))return null;
  if(!globalThis.workbenchSecretStorage)throw Error('Secure account storage is unavailable.');
  return safeStorage.decryptString(fs.readFileSync(workSessionFile));
 });
 ipcMain.handle('work-auth:write',(event,value)=>{
  if(!trusted(event)||typeof value!=='string'||value.length>20000)throw Error('Access denied');
  if(!value){if(fs.existsSync(workSessionFile))fs.unlinkSync(workSessionFile);return;}
  if(!globalThis.workbenchSecretStorage)throw Error('Secure account storage is unavailable.');
  fs.mkdirSync(path.dirname(workSessionFile),{recursive:true});
  fs.writeFileSync(workSessionFile+'.tmp',safeStorage.encryptString(value),{mode:0o600});
  fs.renameSync(workSessionFile+'.tmp',workSessionFile);
 });
 globalThis.workbenchBrowser={
  list:()=>Array.from(views,([id,v])=>({id,url:v.webContents.getURL(),title:v.webContents.getTitle()})),
  async screenshot(raw,signal){
   const url=validUrl(raw);if(!url||new URL(url).username||new URL(url).password)throw Error('Enter an HTTP or HTTPS page URL without credentials.');
   if(signal?.aborted)throw Error('Screenshot cancelled.');
   const shot=new BrowserWindow({show:false,width:1440,height:900,webPreferences:{partition:'persist:workbench-browser',sandbox:true,contextIsolation:true,nodeIntegration:false}});
   const contents=shot.webContents;
   contents.setWindowOpenHandler(()=>({action:'deny'}));
   const guard=(event,target)=>{if(!validUrl(target))event.preventDefault();};
   contents.on('will-navigate',guard);contents.on('will-redirect',guard);
   let timer,abort;
   try{
    const cancelled=new Promise((_,reject)=>{
     timer=setTimeout(()=>reject(Error('The page took too long to load.')),30000);
     abort=()=>reject(Error('Screenshot cancelled.'));
     signal?.addEventListener('abort',abort,{once:true});
    });
    const capture=(async()=>{
     await contents.loadURL(url);
     await new Promise(resolve=>setTimeout(resolve,500));
     if(contents.isDestroyed())throw Error('The screenshot window was closed.');
     const image=await contents.capturePage();
     if(image.isEmpty())throw Error('The page could not be captured.');
     return image.toPNG();
    })();
    return await Promise.race([capture,cancelled]);
   }finally{clearTimeout(timer);if(abort)signal?.removeEventListener('abort',abort);if(!shot.isDestroyed())shot.destroy();}
  },
  async navigate(id,url){const u=validUrl(url);if(!u)throw Error('Only HTTP and HTTPS URLs are supported');const v=getView(id);await v.webContents.loadURL(u);return {url:v.webContents.getURL()};},
  async captureTab(id){const v=views.get(id);if(!v)throw Error('Browser tab not found');const image=await v.webContents.capturePage();if(image.isEmpty())throw Error('The page could not be captured');return image.toPNG().toString('base64');},
  async interact(id,action,selector,value){
   const v=views.get(id);if(!v)throw Error('Browser tab not found');
   if(!['click','fill'].includes(action)||typeof selector!=='string'||selector.length>500)throw Error('Invalid browser action');
   const code='(()=>{const el=document.querySelector('+JSON.stringify(selector)+');if(!el)throw Error("Element not found");'+
    (action==='click'?'el.click();':'if(!(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement))throw Error("Not a text field");el.focus();el.value='+JSON.stringify(String(value||'').slice(0,10000))+';el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));')+'return true;})()';
   return v.webContents.executeJavaScript(code,true);
  },
  async inspect(id){const v=views.get(id);if(!v)throw Error('Browser tab not found');return v.webContents.executeJavaScript("({url:location.href,title:document.title,text:document.body?.innerText.slice(0,30000),links:Array.from(document.querySelectorAll('a[href]')).slice(0,100).map(a=>({text:a.innerText.slice(0,120),url:a.href}))})");}
 };
 if(app.isPackaged){process.env.WORKBENCH_HOST='127.0.0.1';delete process.env.WORKBENCH_TOKEN;}
 globalThis.workbenchBackupTheme={
  read(){const file=path.join(app.getPath('userData'),'workbench-themes.json');return fs.existsSync(file)?fs.readFileSync(file,'utf8'):null;},
  write(value){const parsed=JSON.parse(value);if(!Array.isArray(parsed.custom)||typeof parsed.active!=='string')throw Error('Invalid theme');
   const file=path.join(app.getPath('userData'),'workbench-themes.json');fs.mkdirSync(path.dirname(file),{recursive:true});
   fs.writeFileSync(file+'.tmp',value,{mode:0o600});fs.renameSync(file+'.tmp',file);}
 };
 const {startServer,recoverInterface}=await import('../server/index.mjs');
 server=startServer(app.isPackaged?4318:undefined);
 await new Promise((resolve,reject)=>{if(server.listening)return resolve();server.once('listening',resolve);server.once('error',reject);});
 desktopOrigin='http://127.0.0.1:'+server.address().port;
 tray=new Tray(path.join(__dirname,'..','dist','icon-32.png'));
 tray.setToolTip('Goodstuff-Work');tray.on('double-click',()=>{win?.show();win?.focus();});updateTray();
 if(app.isPackaged)void startMobileServe();
 if(app.isPackaged){process.env.WORKBENCH_API_URL=desktopOrigin;}
 win=new electron.BrowserWindow({show:manualLaunchRequested||!preferences.startsInTray(process.argv),width:1500,height:950,minWidth:680,minHeight:480,backgroundColor:'#080808',icon:path.join(__dirname,'..','dist','icon-512.png'),...(process.platform==='win32'?{titleBarStyle:'hidden',titleBarOverlay:{color:'#080808',symbolColor:'#f0f0f0',height:32}}:{}),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 ipcMain.handle('desktop:settings',event=>{if(!trusted(event))throw Error('Access denied');return preferences.get();});
 ipcMain.handle('desktop:set-setting',(event,key,value)=>{if(!trusted(event))throw Error('Access denied');const result=preferences.set(key,value);if(key==='automaticUpdates')updates?.setEnabled(value);return result;});
 ipcMain.handle('updates:status',event=>{if(!trusted(event))throw Error('Access denied');return updates?.get()||{configured:false,status:'unavailable',message:'Updates require the installed Windows app.'};});
 ipcMain.handle('updates:check',async event=>{if(!trusted(event))throw Error('Access denied');return updates?updates.check():{configured:false,status:'unavailable',message:'Updates require the installed Windows app.'};});
 ipcMain.handle('updates:install',async event=>{
  if(!trusted(event)||!updates)throw Error('Access denied');
  const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Restart and install'],defaultId:0,cancelId:0,message:'Restart Goodstuff-Work to install the update?',detail:'Finish active tasks and save your work first. The app will close and the Windows installer will open.'});
  if(answer.response!==1)return false;
  const file=await updates.installFile();
  app.once('quit',()=>{const child=spawn(file,['--updated','--force-run'],{detached:true,stdio:'ignore',windowsHide:false});child.on('error',error=>diagnostics.log('updates.install',{message:error.message}));child.unref();});
  quitting=true;app.quit();return true;
 });
 ipcMain.handle('completion:target',event=>{
  if(!trusted(event))throw Error('Access denied');
  const target=notificationTarget;notificationTarget=null;return target;
 });
 let unresponsiveAt=0;
 win.on('unresponsive',()=>{unresponsiveAt=Date.now();diagnostics.log('renderer.unresponsive');});
 win.on('responsive',()=>{if(unresponsiveAt)diagnostics.log('renderer.responsive',{durationMs:Date.now()-unresponsiveAt});unresponsiveAt=0;});
 win.webContents.on('render-process-gone',(_event,details)=>diagnostics.log('renderer.gone',{reason:details.reason,exitCode:details.exitCode}));
 const recovery=async bundled=>{try{const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Restore'],defaultId:0,cancelId:0,message:bundled?'Restore the original Workbench interface?':'Restore the previous Workbench interface?',detail:'Projects, sessions and your editable draft will be retained.'});if(answer.response!==1)return;hide();recoverInterface({bundled});win.webContents.reloadIgnoringCache();}catch(e){dialog.showErrorBox('Recovery failed',e.message);}};
 const menu=Menu.getApplicationMenu();
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Workbench',submenu:[{label:'Restore previous interface',click:()=>recovery(false)},{label:'Restore original interface',accelerator:'CmdOrCtrl+Alt+R',click:()=>recovery(true)},{type:'separator'},{role:'quit'}]},...((menu?.items||[]).filter(i=>i.role!=='appMenu').map(i=>({label:i.label,submenu:i.submenu})))]));
 win.on('hide',hide);
 win.on('close',event=>{if(!quitting){event.preventDefault();win.hide();}});
 win.webContents.on('did-start-navigation',(_e,_url,_inPlace,isMainFrame)=>{if(isMainFrame)hide();});
 win.webContents.setWindowOpenHandler(({url})=>{if(validUrl(url))shell.openExternal(url);return {action:'deny'};});
 win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith(desktopOrigin+'/'))e.preventDefault();});
 ipcMain.on('themes:read',event=>{
  if(!trusted(event)){event.returnValue={error:'Access denied'};return;}
  try{
   const file=path.join(app.getPath('userData'),'workbench-themes.json');
   event.returnValue={value:fs.existsSync(file)?fs.readFileSync(file,'utf8'):null};
  }catch(error){event.returnValue={error:error.message};}
 });
 ipcMain.on('themes:write',(event,value)=>{
  if(!trusted(event)||typeof value!=='string'||value.length>100000){event.returnValue={error:'Invalid theme settings'};return;}
  try{
   const parsed=JSON.parse(value);
   if(!Array.isArray(parsed.custom)||typeof parsed.active!=='string')throw Error('Invalid theme settings');
   const file=path.join(app.getPath('userData'),'workbench-themes.json');
   fs.mkdirSync(path.dirname(file),{recursive:true});
   fs.writeFileSync(file+'.tmp',value,{mode:0o600});fs.renameSync(file+'.tmp',file);
   event.returnValue={ok:true};
  }catch(error){event.returnValue={error:error.message};}
 });
 ipcMain.on('theme:colors',(event,background,text)=>{
  if(!trusted(event)||process.platform!=='win32'||!/^#[0-9a-f]{6}$/i.test(background)||!/^#[0-9a-f]{6}$/i.test(text))return;
  win.setTitleBarOverlay({color:background,symbolColor:text,height:32});
 });
 ipcMain.on('external:open',(e,url)=>{if(trusted(e)&&validUrl(url))shell.openExternal(url);});
 ipcMain.handle('oauth:open-browser',(event,url)=>{
  if(!trusted(event)||!validUrl(url)||new URL(url).protocol!=='https:')throw Error('Invalid sign-in link');
  return shell.openExternal(url);
 });
 ipcMain.handle('mobile:url',event=>{if(!trusted(event))throw Error('Access denied');return mobileUrl;});
 ipcMain.handle('project:choose-folder',async(event,initial)=>{
  if(!trusted(event))throw Error('Access denied');
  const result=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory'],...(typeof initial==='string'&&initial?{defaultPath:initial}:{})});
  return result.canceled?null:result.filePaths[0]||null;
 });
 ipcMain.handle('message:save-markdown',async(event,name,text)=>{
  if(!trusted(event)||typeof name!=='string'||typeof text!=='string')return;
  const filename=name.replace(/[^a-zA-Z0-9 _.-]/g,'').slice(0,90)||'Agent response.md';
  const result=await dialog.showSaveDialog(win,{defaultPath:filename,filters:[{name:'Markdown',extensions:['md']}]});
  if(!result.canceled&&result.filePath)await writeFile(result.filePath,text,'utf8');
 });
 ipcMain.handle('solo-dev:save-invoice',async(event,name,bytes)=>{
  if(!trusted(event)||typeof name!=='string'||!/^(?:INV-\d+|DRAFT)\.pdf$/.test(name)||!(bytes instanceof Uint8Array)||bytes.length>20000000)throw Error('Invalid invoice');
  const result=await dialog.showSaveDialog(win,{defaultPath:name,filters:[{name:'PDF',extensions:['pdf']}]});
  if(!result.canceled&&result.filePath)await writeFile(result.filePath,bytes);
 });
 ipcMain.handle('profile-backup:restart',event=>{
  if(!trusted(event))throw Error('Access denied');
  app.relaunch();quitting=true;app.exit(0);
 });
 if(process.platform==='win32'){
  ipcMain.handle('speech:read',(event,text)=>trusted(event)?speakText(text):undefined);
  win.on('closed',stopSpeech);
 }
 ipcMain.on('browser:navigate',(e,id,url,onlyIfMissing)=>{if(!trusted(e)||onlyIfMissing&&views.has(id))return;const u=validUrl(url);if(u)getView(id).webContents.loadURL(u).catch(()=>{});});
 ipcMain.handle('browser:open-external',async(e,id,fallback)=>{
  if(!trusted(e))throw Error('Access denied');
  const url=validUrl(views.get(id)?.webContents.getURL())||validUrl(fallback);
  if(!url)throw Error('Open a browser page first');
  await shell.openExternal(url);
 });
 ipcMain.on('browser:bounds',(e,id,b,show,viewport)=>{if(!trusted(e))return;const view=show?getView(id):views.get(id);if(!show){if(active===view)hide();return;}if(!view)return;if(active!==view){hide();win.contentView.addChildView(view);active=view;}const size=win.getContentBounds();const x=Math.max(0,Math.min(size.width,Math.round(b.x||0))),y=Math.max(0,Math.min(size.height,Math.round(b.y||0)));const width=Math.max(0,Math.min(size.width-x,Math.round(b.width||0))),height=Math.max(0,Math.min(size.height-y,Math.round(b.height||0)));view.setBounds({x,y,width,height});applyViewport(view,viewport,width,height);});
 ipcMain.handle('browser:capture',async(e,id)=>{if(!trusted(e))throw Error('Access denied');const v=views.get(id);if(!v)throw Error('Open a browser page first');return capture(v,id);});
 ipcMain.on('browser:close',(e,id)=>{if(!trusted(e))return;const v=views.get(id);if(v){if(active===v)hide();v.webContents.close();views.delete(id);}});
 ipcMain.on('browser:action',(e,id,action)=>{if(!trusted(e))return;const h=views.get(id)?.webContents.navigationHistory;if(!h)return;if(action==='back'&&h.canGoBack())h.goBack();if(action==='forward'&&h.canGoForward())h.goForward();});
 await win.loadURL(desktopOrigin+'/');
 win.on('closed',()=>{for(const v of views.values())v.webContents.close();views.clear();win=null;active=null;});
}
if(app.requestSingleInstanceLock()){
 app.on('second-instance',(_event,argv)=>{if(!argv.includes(loginFlag)){manualLaunchRequested=true;win?.show();win?.focus();}});
 app.whenReady().then(create).catch(e=>{console.error(e);app.quit();});
}else app.quit();
app.on('before-quit',()=>{quitting=true;server?.close();});

