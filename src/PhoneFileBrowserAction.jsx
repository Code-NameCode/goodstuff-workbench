import React,{useState} from 'react';
import {ExternalLink} from 'lucide-react';

export default function PhoneFileBrowserAction({projectId,path,api,fail}){
 const [busy,B]=useState(false),[fallback,F]=useState('');
 const linked=!['localhost','127.0.0.1','[::1]','appassets.androidplatform.net'].includes(window.location.hostname);
 if(!linked)return null;
 const supported=/\.(?:html?|css|m?js|json|svg|png|jpe?g|gif|webp|ico|pdf|txt|md|markdown|csv)$/i.test(path||'');
 async function open(){
  const native=!!window.GoodstuffDevice?.openExternal;
  const tab=native?null:window.open('about:blank','_blank');
  if(tab)tab.opener=null;
  B(true);F('');
  try{
   const result=await api('file-browser/open','POST',{projectId,file:path});
   const url=new URL(result.url,window.location.origin).href;
   if(native)window.GoodstuffDevice.openExternal(url);
   else if(tab)tab.location.href=url;
   else F(url);
  }catch(error){tab?.close();fail(error);}
  finally{B(false);}
 }
 return <><button type="button" className="secondary" disabled={!supported||busy} onClick={open}
  title={supported?'Open the selected file in this device’s browser':'Select a browser-viewable file'}>
  <ExternalLink size={14} aria-hidden="true"/>Open in browser</button>
  {fallback&&<a className="secondary" href={fallback} target="_blank" rel="noopener noreferrer">Open browser link</a>}
 </>;
}
