import {useEffect,useState} from 'react';

const mobileQuery='(max-width:760px), (hover:none) and (pointer:coarse)';

export function useIsMobile(){
 const [mobile,setMobile]=useState(()=>window.matchMedia(mobileQuery).matches);
 useEffect(()=>{const query=window.matchMedia(mobileQuery);const change=()=>setMobile(query.matches);query.addEventListener('change',change);change();return()=>query.removeEventListener('change',change);},[]);
 return mobile;
}

export function useMobileSurface(){
 useEffect(()=>{
  const query=window.matchMedia(mobileQuery),viewport=window.visualViewport;
  const root=document.documentElement;
  let frame=0,nativeInsets=false,baseline=window.innerHeight,viewportWidth=window.innerWidth;
  function setOverlap(value){root.style.setProperty('--mobile-ime-overlap',`${Math.max(0,value)}px`);}
  function nativeIme(value){nativeInsets=true;setOverlap(Number(value)||0);}
  if(navigator.userAgent.includes('GoodstuffAndroid'))window.goodstuffImeInsets=nativeIme;
  function update(){
   frame=0;
   if(!query.matches){root.style.removeProperty('--mobile-viewport-height');root.style.removeProperty('--mobile-viewport-top');root.style.removeProperty('--mobile-ime-overlap');root.removeAttribute('data-mobile-editing');return;}
   root.style.setProperty('--mobile-viewport-height',`${viewport?.height||window.innerHeight}px`);
   root.style.setProperty('--mobile-viewport-top',`${viewport?.offsetTop||0}px`);
   const el=document.activeElement;
   const editing=!!el?.matches('textarea, input:not([type=file]):not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]), [contenteditable=true]');
   root.toggleAttribute('data-mobile-editing',editing);
   if(window.innerWidth!==viewportWidth){viewportWidth=window.innerWidth;baseline=window.innerHeight;}
   if(!editing)baseline=Math.max(baseline,window.innerHeight);
   if(!nativeInsets)setOverlap(Math.max(0,window.innerHeight-(viewport?.height||window.innerHeight)-(viewport?.offsetTop||0),editing?baseline-window.innerHeight:0));
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update);}
  function change(){schedule();}
  query.addEventListener('change',change);
  window.addEventListener('resize',schedule);viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',schedule);
  document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);update();
  return()=>{cancelAnimationFrame(frame);query.removeEventListener('change',change);window.removeEventListener('resize',schedule);viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',schedule);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);if(window.goodstuffImeInsets===nativeIme)delete window.goodstuffImeInsets;root.style.removeProperty('--mobile-viewport-height');root.style.removeProperty('--mobile-viewport-top');root.style.removeProperty('--mobile-ime-overlap');root.removeAttribute('data-mobile-editing');};
 },[]);
}
