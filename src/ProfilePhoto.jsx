import React,{useRef} from 'react';

export default function ProfilePhoto({photo,onPhoto,fail}){
 const fileInput=useRef(null);
 async function select(event){
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>10_000_000){
   fail(Error('Choose a PNG, JPEG, WebP, or GIF image under 10 MB'));return;
  }
  let bitmap;
  try{
   bitmap=await createImageBitmap(file);
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=160;
   const edge=Math.min(bitmap.width,bitmap.height);
   canvas.getContext('2d').drawImage(bitmap,(bitmap.width-edge)/2,(bitmap.height-edge)/2,edge,edge,0,0,160,160);
   onPhoto(canvas.toDataURL('image/webp',0.86));
  }catch{fail(Error('Could not load the profile picture'));}
  finally{bitmap?.close();}
 }
 return <div className="profile-photo-settings">
  <span className="avatar profile-avatar"><img src={photo||'/icon.svg'} alt="Profile picture"/></span>
  <button type="button" className="secondary" onClick={()=>fileInput.current?.click()}>Choose profile picture</button>
  {photo&&<button type="button" className="text-btn" onClick={()=>onPhoto('')}>Remove</button>}
  <input aria-label="Profile picture file" ref={fileInput} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={select}/>
 </div>;
}
