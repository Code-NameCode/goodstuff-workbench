import React,{useEffect,useState} from 'react';
import {readPreferences,applyPreferences,exportLocal,previewLocal,saveLocalBackup} from './profile-backup-client.js';

export default function ProfileBackupSettings({local=false}){
 const [password,setPassword]=useState(''),[file,setFile]=useState(null),[preview,setPreview]=useState(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[recovery,setRecovery]=useState(false),[pending,setPending]=useState(false);
 async function request(route,body){
  const response=await fetch('/api/profile-backup/'+route,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Backup operation failed');return data;
 }
 useEffect(()=>{if(!local)request('status').then(s=>{setRecovery(s.recovery);setPending(s.pending);}).catch(e=>setMessage(e.message));},[local]);
 async function run(action){
  setBusy(true);setMessage('');
  try{await action();}catch(error){setMessage(error.message);}finally{setBusy(false);}
 }
 function requirePassword(){if(password.length<12)throw Error('Use a password of at least 12 characters.');}
 async function exportProfile(){
  requirePassword();
  let skipped=[];
  if(local){await saveLocalBackup(await exportLocal(password));}
  else{
   const result=await request('export',{password,preferences:readPreferences()});
   skipped=result.skipped||[];
   const url=location.origin+'/api/profile-backup/download/'+result.token;
   if(window.GoodstuffDevice?.saveProfileBackup)window.GoodstuffDevice.saveProfileBackup(url);
   else{const a=document.createElement('a');a.href=url;a.download='Workbench-profile.wbp';a.click();}
  }
  setPassword('');setMessage('Encrypted backup prepared for download.'+(skipped.length?' Skipped links or unavailable projects: '+skipped.join(', '):''));
 }
 async function inspect(){
  requirePassword();if(!file)throw Error('Choose a backup file.');
  let result;
  if(local)result=await previewLocal(file,password);
  else{
   const response=await fetch('/api/profile-backup/preview',{method:'POST',headers:{'X-Backup-Password':encodeURIComponent(password),'Content-Type':'application/octet-stream'},body:file});
   result=await response.json();if(!response.ok)throw Error(result.error||'Could not inspect backup');
  }
  setPreview(result);
 }
 async function restore(){
  if(!preview||!confirm('Replace current profile data? A recovery snapshot will be kept.'))return;
  const previous=readPreferences(local);
  // Keep the device preferences available for recovery across the reload.
  localStorage.setItem('wb-profile-restore-recovery',JSON.stringify({local,preferences:previous}));
  try{
   applyPreferences(preview.preferences,local);
   if(local){location.reload();return;}
   await request('commit',{token:preview.token,preferences:previous});
  }catch(error){applyPreferences(previous,local);throw error;}
  setPending(true);setPreview(null);setPassword('');
  if(window.workbenchDesktop?.restartForProfileRestore){await window.workbenchDesktop.restartForProfileRestore();return;}
  setMessage('Restore staged. Restart the Windows host to finish, then reload this page.');
 }
 async function recover(){
  if(!confirm('Restore the previous recovery snapshot?'))return;
  if(local){
   const saved=JSON.parse(localStorage.getItem('wb-profile-restore-recovery')||'null');
   if(!saved?.local)throw Error('No device recovery snapshot is available.');
   applyPreferences(saved.preferences,true);location.reload();return;
  }
  const result=await request('recover',{});
  if(result.preferences)applyPreferences(result.preferences);
  setPending(true);
  if(window.workbenchDesktop?.restartForProfileRestore)await window.workbenchDesktop.restartForProfileRestore();
  else setMessage('Recovery staged. Restart the Windows host to finish.');
 }
 return <section className="profile-backup"><h2>Backup</h2>
  <p>Export or restore {local?'this device’s local profile':'the workspace and this device’s profile'} using a password-encrypted backup.</p>
  <p>{local?'Saved connections retain their original vault passphrase.':'Project folders and saved credentials are included. Symbolic links and active device pairings are excluded. Backups can be large.'}</p>
  <label>Backup password<input type="password" autoComplete="new-password" value={password} onChange={e=>{setPassword(e.target.value);setPreview(null);}} placeholder="At least 12 characters"/></label>
  <div><button className="primary" disabled={busy||pending} onClick={()=>run(exportProfile)}>Export Profile Data</button></div>
  <hr/>
  <label>Backup file<input type="file" accept=".wbp,application/octet-stream" onChange={e=>{setFile(e.target.files?.[0]||null);setPreview(null);}}/></label>
  <div><button className="secondary" disabled={busy||pending||!file} onClick={()=>run(inspect)}>Import Profile Data</button></div>
  {preview&&<div role="region" aria-label="Restore preview">
   <h3>Restore preview</h3><p>Created {new Date(preview.created).toLocaleString()}</p>
   {local?<p>{Object.keys(preview.preferences).length} saved device settings and data entries</p>:<>
    <p>{preview.projects.length} projects · {preview.files} files · {Math.round(preview.bytes/1024)} KB</p>
    {preview.skipped?.length>0&&<p>Skipped entries: {preview.skipped.join(', ')}</p>}
    <p>Projects will be restored into Workbench’s managed project folder.</p>
   </>}
   <p>Import replaces existing profile data. A recovery snapshot will be retained.</p>
   <button className="primary" disabled={busy} onClick={()=>run(restore)}>Confirm replacement</button>
   <button className="secondary" onClick={()=>setPreview(null)}>Cancel</button>
  </div>}
  {(recovery||local&&!!localStorage.getItem('wb-profile-restore-recovery'))&&<div><button className="secondary" disabled={busy||pending} onClick={()=>run(recover)}>Restore recovery snapshot</button></div>}
  {pending&&!window.workbenchDesktop&&<p>Restart the Windows host to apply the staged restore.</p>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
