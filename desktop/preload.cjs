const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('workbenchDesktop',{
 synthesizeSpeech:text=>ipcRenderer.invoke('speech:synthesize',text),
 ...(process.platform==='win32'?{speakText:text=>ipcRenderer.invoke('speech:read',text),stopSpeaking:()=>ipcRenderer.send('speech:stop')}:{}),
 saveMarkdown:(name,text)=>ipcRenderer.invoke('message:save-markdown',name,text),
 customTitleBar: process.platform==='win32',
 mobileUrl:()=>ipcRenderer.invoke('mobile:url'),
 onPairPhone:fn=>{const cb=()=>fn();ipcRenderer.on('mobile:pair',cb);return()=>ipcRenderer.removeListener('mobile:pair',cb)},
 setTheme:(background,text)=>ipcRenderer.send('theme:colors',background,text),
 readThemeSettings:()=>{const result=ipcRenderer.sendSync('themes:read');if(result.error)throw Error(result.error);return result.value;},
 writeThemeSettings:value=>{const result=ipcRenderer.sendSync('themes:write',value);if(result.error)throw Error(result.error);},
 openExternal:url=>ipcRenderer.send('external:open',url),
 chooseProjectFolder:initial=>ipcRenderer.invoke('project:choose-folder',initial),
 browserClose:id=>ipcRenderer.send('browser:close',id),
 browserNavigate:(id,url,onlyIfMissing=false)=>ipcRenderer.send('browser:navigate',id,url,onlyIfMissing),
 browserOpenExternal:(id,url)=>ipcRenderer.invoke('browser:open-external',id,url),
 browserBounds:(id,bounds,show,viewport)=>ipcRenderer.send('browser:bounds',id,bounds,show,viewport),
 browserAction:(id,action)=>ipcRenderer.send('browser:action',id,action),
 browserCapture:id=>ipcRenderer.invoke('browser:capture',id),
 onBrowserReference:fn=>{const cb=(_e,data)=>fn(data);ipcRenderer.on('browser:reference',cb);return()=>ipcRenderer.removeListener('browser:reference',cb)},
 onBrowserError:fn=>{const cb=(_e,data)=>fn(data);ipcRenderer.on('browser:reference-error',cb);return()=>ipcRenderer.removeListener('browser:reference-error',cb)},
 onPalette:fn=>{const cb=()=>fn();ipcRenderer.on('palette:open',cb);return()=>ipcRenderer.removeListener('palette:open',cb)}
});
