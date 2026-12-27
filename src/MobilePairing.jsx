import React,{useEffect,useState} from 'react';
import QRCode from 'qrcode';

async function request(route,method='GET',body){
 const response=await fetch('/api/mobile/'+route,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Request failed');return data;
}
export default function MobilePairing(){
 const [qr,setQr]=useState(''),[link,setLink]=useState(''),[devices,setDevices]=useState([]),[error,setError]=useState(''),[expires,setExpires]=useState(0);
 async function loadDevices(){const result=await request('devices');setDevices(result.devices);}
 useEffect(()=>{loadDevices().catch(error=>setError(error.message));},[]);
 async function generate(){
  setError('');
  try{
   const currentUrl=await window.workbenchDesktop.mobileUrl();
   if(!currentUrl)throw Error('Connect Tailscale on this laptop, then retry from the tray icon.');
   const result=await request('pair/start','POST',{});
   const pairingLink=currentUrl+'#pair='+result.code;
   setQr(await QRCode.toDataURL(pairingLink,{width:280,margin:2,errorCorrectionLevel:'M'}));setLink(pairingLink);
   setExpires(result.expires);
  }catch(failure){setError(failure.message);}
 }
 async function revoke(id){
  if(!confirm('Disconnect this phone from the laptop?'))return;
  try{await request('revoke','POST',{id});await loadDevices();}catch(failure){setError(failure.message);}
 }
 return <div className="mobile-pairing">
  <p>Both devices must be signed in to the same Tailscale network. Scan once to open this laptop’s full workspace on your phone.</p>
  <button type="button" className="primary" onClick={generate}>Show pairing QR code</button>
  {qr&&<div className="pair-code"><img src={qr} width="280" height="280" alt="QR code to pair this phone"/><p>Expires at {new Date(expires).toLocaleTimeString()}. The code works once.</p><button type="button" className="secondary" onClick={()=>navigator.clipboard.writeText(link).catch(failure=>setError(failure.message))}>Copy pairing link</button></div>}
  <h3>Connected phones</h3>
  {devices.length?devices.map(device=><div className="paired-device" key={device.id}><span>{device.name}<small>Paired {new Date(device.created).toLocaleString()}</small></span><button type="button" className="secondary" onClick={()=>revoke(device.id)}>Disconnect</button></div>):<p>No phones paired yet.</p>}
  <button type="button" className="secondary" onClick={()=>loadDevices().catch(failure=>setError(failure.message))}>Refresh devices</button>
  {error&&<p role="alert">{error}</p>}
 </div>;
}
