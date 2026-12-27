import {useLayoutEffect,useState} from 'react';
import {applyTheme,loadThemes,storeThemes,themePresets} from './themes.js';

export function useThemes(){
 const [storage]=useState(()=>window.workbenchDesktop?.readThemeSettings?{
  getItem:()=>window.workbenchDesktop.readThemeSettings(),
  setItem:(_key,value)=>window.workbenchDesktop.writeThemeSettings(value)
 }:localStorage);
 const [settings,setSettings]=useState(()=>loadThemes(storage));
 const [preview,setPreview]=useState(null);
 const themes=[...themePresets,...settings.custom];
 const active=themes.find(t=>t.id===settings.active)||themePresets[0];
 useLayoutEffect(()=>{
  const theme=preview||active;
  applyTheme(theme);
  window.workbenchDesktop?.setTheme?.(theme.background,theme.text);
 },[preview,active]);
 function commit(next){storeThemes(next,storage);setSettings(next);setPreview(null);}
 function select(id){if(themes.some(t=>t.id===id))commit({...settings,active:id});}
 function save(theme){
  const custom=settings.custom.filter(t=>t.id!==theme.id);
  commit({active:theme.id,custom:[...custom,theme]});
 }
 function remove(id){
  commit({active:settings.active===id?'midnight':settings.active,custom:settings.custom.filter(t=>t.id!==id)});
 }
 return {themes,active:active.id,preview:setPreview,select,save,remove};
}
