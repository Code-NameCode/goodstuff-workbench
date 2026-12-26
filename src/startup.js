export function finishStartup(){
 const splash=document.getElementById('startup-splash');
 if(!splash)return;
 const root=document.getElementById('root');
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  splash.remove();root.inert=false;return;
 }
 const image=splash.querySelector('img');
 let timer=setTimeout(dismiss,3800);
 function dismiss(){
  clearTimeout(timer);
  image.removeEventListener('load',loaded);image.removeEventListener('error',dismiss);
  splash.classList.add('leaving');root.inert=false;
  setTimeout(()=>splash.remove(),240);
 }
 function loaded(){
  clearTimeout(timer);
  if(!image.naturalWidth){dismiss();return;}
  const resource=performance.getEntriesByName(image.currentSrc).at(-1);
  const elapsed=resource?.responseEnd?performance.now()-resource.responseEnd:0;
  timer=setTimeout(dismiss,Math.max(0,3000-elapsed));
 }
 if(image.complete)loaded();
 else{image.addEventListener('load',loaded,{once:true});image.addEventListener('error',dismiss,{once:true});}
}
