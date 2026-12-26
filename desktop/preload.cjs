const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('workbenchDesktop',{
 ...(process.platform==='win32'?{speakText:text=>ipcRenderer.invoke('speech:read',text),stopSpeaking:()=>ipcRenderer.send('speech:stop')}:{}),
 saveMarkdown:(name,text)=>ipcRenderer.invoke('message:save-markdown',name,text),
 customTitleBar: process.platform==='win32',
 openExternal:url=>ipcRenderer.send('external:open',url),
 browserClose:id=>ipcRenderer.send('browser:close',id),
 browserNavigate:(id,url)=>ipcRenderer.send('browser:navigate',id,url),
 browserOpenExternal:(id,url)=>ipcRenderer.invoke('browser:open-external',id,url),
 browserBounds:(id,bounds,show)=>ipcRenderer.send('browser:bounds',id,bounds,show),
 browserAction:(id,action)=>ipcRenderer.send('browser:action',id,action),
 browserCapture:id=>ipcRenderer.invoke('browser:capture',id),
 onBrowserReference:fn=>{const cb=(_e,data)=>fn(data);ipcRenderer.on('browser:reference',cb);return()=>ipcRenderer.removeListener('browser:reference',cb)},
 onBrowserError:fn=>{const cb=(_e,data)=>fn(data);ipcRenderer.on('browser:reference-error',cb);return()=>ipcRenderer.removeListener('browser:reference-error',cb)},
 onPalette:fn=>{const cb=()=>fn();ipcRenderer.on('palette:open',cb);return()=>ipcRenderer.removeListener('palette:open',cb)}
});
