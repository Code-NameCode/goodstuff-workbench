import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import PairScanner from './PairScanner.jsx';
import {finishStartup} from '../src/startup.js';
import './pairing.css';
function Pairing(){
 const [address,setAddress]=useState(''),[error,setError]=useState('');
 useEffect(()=>{finishStartup();window.goodstuffDesktopError=setError;return()=>{delete window.goodstuffDesktopError;};},[]);
 function connect(value){
  setError('');
  if(window.GoodstuffDevice){window.GoodstuffDevice.connect(value);return;}
  try{const url=new URL(value);if(url.protocol!=='https:'||!url.hostname.endsWith('.ts.net')||url.username||url.password)throw Error('Use the HTTPS pairing link from your desktop.');window.location.assign(url.href);}catch(failure){setError(failure.message);}
 }
 return <main className="pairing"><img src="./brand-mark.svg" width="64" height="64" alt=""/><h1>Connect to Goodstuff-Work</h1><p>Open Goodstuff-Work on your computer and choose Pair a phone. Connect both devices to the same Tailscale network, then scan the QR code.</p><PairScanner onFound={connect}/><form onSubmit={event=>{event.preventDefault();connect(address.trim());}}><label htmlFor="pair-link">Or paste your desktop pairing link</label><input id="pair-link" type="url" required value={address} onChange={event=>setAddress(event.target.value)} placeholder="https://computer.ts.net:8443/#pair=…"/><button type="submit">Connect to desktop</button></form>{error&&<p role="alert">{error}</p>}<p className="hint">Your computer must stay on and connected while you use the mobile app. Sign in after connecting.</p></main>;
}
createRoot(document.getElementById('root')).render(<Pairing/>);
