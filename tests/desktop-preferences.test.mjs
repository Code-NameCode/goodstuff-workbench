import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import preferences from '../desktop/preferences.cjs';

test('notification and tray preferences persist and Windows owns login registration',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-desktop-settings-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const {createDesktopPreferences,loginFlag}=preferences;
 let registered=false,enabled=false;
 const app={isPackaged:true,getPath:()=>dir,
  getLoginItemSettings:options=>{assert.deepEqual(options.args,[loginFlag]);return {openAtLogin:registered,executableWillLaunchAtLogin:registered&&enabled};},
  setLoginItemSettings:options=>{assert.deepEqual(options.args,[loginFlag]);registered=options.openAtLogin;enabled=options.enabled;}};
 const first=createDesktopPreferences(app,()=>{});
 assert.equal(first.get().launchAtLogin,false);
 assert.equal(first.allowsNotification('model'),true);
 first.set('modelNotifications',false);
 first.set('startInTray',true);
 const restored=createDesktopPreferences(app,()=>{});
 assert.equal(restored.allowsNotification('model'),false);
 assert.equal(restored.allowsNotification('research'),true);
 restored.set('notifications',false);
 assert.equal(restored.allowsNotification('research'),false);
 assert.equal(restored.startsInTray([]),false);
 if(process.platform==='win32'){
  assert.equal(restored.set('launchAtLogin',true).launchAtLogin,true);
  assert.equal(restored.startsInTray([loginFlag]),true);
  enabled=false;
  assert.equal(restored.get().launchAtLogin,false);
  assert.equal(restored.set('launchAtLogin',false).launchAtLogin,false);
  assert.equal(registered,false);
 }
});
