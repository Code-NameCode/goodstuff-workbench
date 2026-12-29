import glowSvg from '../public/session-glow.svg?raw';
import './appearance.css';
import {useLayoutEffect,useState} from 'react';
import {applyTheme,applyAppearance,normalizeAppearance,loadThemes,storeThemes,themePresets} from './themes.js';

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
  const theme={...(preview||active),...Object.fromEntries(Object.entries(settings.appearance||{}).filter(([key])=>['font','size'].includes(key)))};
  document.documentElement.style.setProperty('--session-glow',`url("data:image/svg+xml,${encodeURIComponent(glowSvg.replaceAll('#00a86b',theme.accent))}")`);
  applyTheme(theme);applyAppearance(settings.appearance);
  window.workbenchDesktop?.setTheme?.(theme.background,theme.text);
 },[preview,active,settings.appearance]);
 function commit(next){storeThemes(next,storage);setSettings(next);setPreview(null);}
 function select(id){if(themes.some(t=>t.id===id))commit({...settings,active:id});}
 function save(theme){
  const custom=settings.custom.filter(t=>t.id!==theme.id);
  commit({...settings,active:theme.id,custom:[...custom,theme]});
 }
 function remove(id){
  commit({...settings,active:settings.active===id?'midnight':settings.active,custom:settings.custom.filter(t=>t.id!==id)});
 }
 function setAppearance(patch){commit({...settings,appearance:normalizeAppearance({...settings.appearance,...patch})});}
 function reset(){commit({...settings,active:'midnight',appearance:normalizeAppearance()});}
 return {appearance:settings.appearance,setAppearance,reset,themes,active:active.id,preview:setPreview,select,save,remove};
}
