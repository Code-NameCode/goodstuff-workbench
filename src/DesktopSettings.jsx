import React,{useEffect,useState} from 'react';

export default function DesktopSettings(){
 const [settings,setSettings]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [update,setUpdate]=useState(null),[updateBusy,setUpdateBusy]=useState(false);
 const desktop=window.workbenchDesktop;
 useEffect(()=>{
  let mounted=true;
  function read(){desktop.desktopSettings().then(value=>{if(mounted)setSettings(value);}).catch(failure=>{if(mounted)setError(failure.message);});}
  function refresh(){if(!busy)read();}
  refresh();window.addEventListener('focus',refresh);
  return ()=>{mounted=false;window.removeEventListener('focus',refresh);};
 },[desktop,busy]);
 useEffect(()=>{
  if(!desktop.updateStatus)return;
  let mounted=true;
  const read=()=>desktop.updateStatus().then(value=>{if(mounted)setUpdate(value);}).catch(failure=>{if(mounted)setError(failure.message);});
  read();const timer=setInterval(read,3000);return()=>{mounted=false;clearInterval(timer);};
 },[desktop]);
 async function updateAction(install=false){
  setUpdateBusy(true);setError('');
  try{const result=await (install?desktop.installUpdate():desktop.checkUpdates());if(!install)setUpdate(result);}
  catch(failure){setError(failure.message);}
  finally{setUpdateBusy(false);}
 }
 async function save(key,value){
  setBusy(true);setError('');
  try{setSettings(await desktop.setDesktopSetting(key,value));}
  catch(failure){setError(failure.message);}
  finally{setBusy(false);}
 }
 function toggle(key,label,disabled=false){
  return <label className="solo-toggle"><input type="checkbox" checked={settings[key]} disabled={disabled||busy} onChange={event=>void save(key,event.target.checked)}/>{label}</label>;
 }
 return <section>
  <h2>Desktop</h2>
  {error&&<p role="alert">{error}</p>}
  {settings&&<>
   <h3>Notifications</h3>
   {toggle('notifications','Desktop notifications')}
   {toggle('modelNotifications','Completed model replies',!settings.notifications)}
   {toggle('researchNotifications','Completed research reports',!settings.notifications)}
   <h3>Startup</h3>
   {toggle('launchAtLogin','Launch at Windows sign-in',!settings.loginSupported)}
   {toggle('startInTray','Start in tray at sign-in',!settings.loginSupported||!settings.launchAtLogin)}
   {!settings.loginSupported&&<p className="sub">Startup settings are available in the installed Windows app.</p>}
   <h3>Updates</h3>
   {toggle('automaticUpdates','Automatically check and download updates',!update?.configured)}
   {update&&<p className="sub" role="status">{update.message}</p>}
   <div className="actions"><button className="secondary" disabled={!update?.configured||updateBusy||['checking','downloading'].includes(update?.status)} onClick={()=>void updateAction()}>Check for updates</button>
    {update?.status==='downloaded'&&<button className="primary" disabled={updateBusy} onClick={()=>void updateAction(true)}>Restart and install {update.availableVersion}</button>}</div>
  </>}
 </section>;
}
