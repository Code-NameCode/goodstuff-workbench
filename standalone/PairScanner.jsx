import React,{useEffect,useRef,useState} from 'react';
import jsQR from 'jsqr';

export default function PairScanner({onFound}){
 const video=useRef(null),[active,setActive]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  if(!active)return;
  let stream,timer,stopped=false;
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
  async function start(){
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}});
    if(stopped){stream.getTracks().forEach(track=>track.stop());return;}
    video.current.srcObject=stream;await video.current.play();scan();
   }catch(failure){setError(failure.message||'Camera unavailable');setActive(false);}
  }
  function scan(){
   if(stopped)return;
   const view=video.current;
   if(view?.readyState>=2&&view.videoWidth){
    canvas.width=Math.min(640,view.videoWidth);canvas.height=Math.round(canvas.width*view.videoHeight/view.videoWidth);
    context.drawImage(view,0,0,canvas.width,canvas.height);
    const pixels=context.getImageData(0,0,canvas.width,canvas.height);
    const found=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'});
    if(found?.data){onFound(found.data);setActive(false);return;}
   }
   timer=setTimeout(scan,150);
  }
  void start();
  return()=>{stopped=true;clearTimeout(timer);stream?.getTracks().forEach(track=>track.stop());if(video.current)video.current.srcObject=null;};
 },[active,onFound]);
 return <div className="pair-scanner"><button type="button" className="button primary" onClick={()=>{setError('');setActive(value=>!value);}}>{active?'Stop camera':'Scan pairing QR code'}</button>{active&&<video ref={video} playsInline muted aria-label="QR camera preview"/>}{error&&<p role="alert" className="error">{error}</p>}</div>;
}
