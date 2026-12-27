import React,{useLayoutEffect,useRef,useState} from 'react';
import {Monitor,Tablet,Smartphone} from 'lucide-react';
import './device-viewport.css';

export const viewportSizes={
 desktop:{width:1280,height:800},
 tablet:{width:768,height:1024},
 mobile:{width:390,height:844}
};

export function ViewportSelector({value='desktop',onChange}){
 return <div className="viewport-selector" role="group" aria-label="Preview viewport">
  {[['desktop','Desktop',Monitor],['tablet','Tablet',Tablet],['mobile','Mobile',Smartphone]].map(([id,label,Icon])=>
   <button key={id} type="button" aria-label={label} aria-pressed={value===id} onClick={()=>onChange(id)} title={label+' viewport'}>
    <Icon size={15} aria-hidden="true"/><span>{label}</span>
   </button>)}
 </div>;
}

// Keep the CSS viewport at the selected device width, scaling its presentation
// to fit narrow panes. Native browser views are positioned by the desktop host.
export default function DeviceViewport({mode='desktop',native=false,surfaceRef,children}){
 const stage=useRef(null),[size,setSize]=useState({width:0,height:0});
 const preset=viewportSizes[mode];
 useLayoutEffect(()=>{
  const el=stage.current;if(!el)return;
  const measure=()=>{const {width,height}=el.getBoundingClientRect();setSize(old=>old.width===width&&old.height===height?old:{width,height});};
  measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();
 },[]);
 const scale=preset?Math.min(1,(size.width||preset.width)/preset.width,(size.height||preset.height)/preset.height):1;
 const logical=preset&&!native?{width:preset.width,height:preset.height,transform:'scale('+scale+')'}:undefined;
 return <div ref={stage} className={'viewport-stage '+(preset?'device-mode':'')}>
  <div ref={surfaceRef} className="viewport-surface" style={preset?{width:preset.width*scale,height:preset.height*scale}:undefined}>
   <div className="viewport-content" style={logical}>{children}</div>
  </div>
 </div>;
}
