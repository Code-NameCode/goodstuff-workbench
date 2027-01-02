import React,{useCallback,useEffect,useRef,useState} from 'react';
import * as auth from './work-auth-client.js';
import {finishStartup} from './startup.js';
import WorkAuthScreen from './WorkAuthScreen.jsx';
import './work-auth.css';

function AdminUsers({onClose,onLogout}){
 const [users,setUsers]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [banTarget,setBanTarget]=useState(null),[banDate,setBanDate]=useState('');
 const dialog=useRef(null);
 const load=useCallback(async()=>{setUsers(await auth.rpc('work_admin_users'));},[]);
 useEffect(()=>{dialog.current?.showModal();load().catch(e=>setError(e.message));},[load]);
 async function action(user,kind){
  let until=null;
  if(kind==='temporary'){
   const date=new Date(banDate);if(!Number.isFinite(date.getTime())||date<=new Date()){setError('Enter a future date and time.');return;}until=date.toISOString();kind='ban';
  }
  if(kind==='ban'&&!confirm('Ban '+user.email+'?'))return;
  setBusy(true);setError('');
  try{await auth.rpc('work_admin_update',{target_id:user.user_id,action_name:kind,until_time:until});setBanTarget(null);setBanDate('');await load();}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <dialog ref={dialog} className="work-auth-dialog" onClose={onClose}>
  <header><h2>User management</h2><button onClick={()=>dialog.current.close()}>Close</button></header>
  <button onClick={onLogout}>Log out</button>
  {error&&<p role="alert">{error}</p>}
  {users.map(u=><article key={u.user_id}><strong>{u.email}</strong><p>Registered {new Date(u.registered_at).toLocaleString()}</p>
   <p>{u.approved?'Approved':'Pending approval'} · {u.administrator?'Administrator · ':''}{u.banned?(u.ban_until?'Banned until '+new Date(u.ban_until).toLocaleString():'Indefinitely banned'):'Not banned'}</p>
   <div>{!u.approved&&<button disabled={busy} onClick={()=>action(u,'approve')}>Approve</button>}
    {u.banned?<button disabled={busy} onClick={()=>action(u,'unban')}>Unban</button>:<>
     <button disabled={busy} onClick={()=>{setBanTarget(u.user_id);setBanDate('');setError('');}}>Temporary ban</button>
     <button disabled={busy} onClick={()=>action(u,'ban')}>Ban indefinitely</button></>}</div></article>)}
  {banTarget&&<form onSubmit={e=>{e.preventDefault();const user=users.find(u=>u.user_id===banTarget);if(user)void action(user,'temporary');}}>
   <label>Ban until <input type="datetime-local" required value={banDate} onChange={e=>setBanDate(e.target.value)}/></label>
   <button disabled={busy}>Confirm temporary ban</button><button type="button" onClick={()=>setBanTarget(null)}>Cancel</button>
  </form>}
 </dialog>;
}

export default function WorkAuthGate({children,host=false}){
 // The login and verification screens also need to dismiss the splash.
 useEffect(finishStartup,[]);
 const [state,S]=useState('loading'),[status,T]=useState(null),[mode,M]=useState('login');
 const [email,E]=useState(''),[password,P]=useState(''),[message,N]=useState(''),[busy,B]=useState(false),[admin,A]=useState(false);
 const alive=useRef(true),recovery=useRef(false);
 const verify=useCallback(async()=>{
  try{
   if(!await auth.loadSession()){if(alive.current){S('login');T(null);}return;}
   const result=await auth.accessStatus();
   if(!alive.current)return;
   T(result);
   if(recovery.current){M('password');S('login');return;}
   if(!result.allowed){S('pending');return;}
   if(host)await auth.hostSession();
   if(alive.current){S('ready');N('');}
  }catch(e){if(alive.current){S('offline');N(e.message||'Online account verification is unavailable.');}}
 },[host]);
 useEffect(()=>{
  alive.current=true;
  async function callback(url){
   try{const result=await auth.consumeCallback(url);if(result==='recovery')recovery.current=true;await verify();}
   catch(e){if(alive.current){N(e.message);S('login');}}
  }
  void callback(location.href);
  const link=e=>void callback(e.detail);
  const openAccount=()=>A(true);
  window.addEventListener('work-auth-link',link);
  window.addEventListener('work-account-open',openAccount);
  if(window.goodstuffAuthLink){const url=window.goodstuffAuthLink;delete window.goodstuffAuthLink;void callback(url);}
  const timer=setInterval(()=>void verify(),30000);
  const resume=()=>{if(document.visibilityState==='visible')void verify();};
  document.addEventListener('visibilitychange',resume);
  return()=>{alive.current=false;clearInterval(timer);window.removeEventListener('work-auth-link',link);window.removeEventListener('work-account-open',openAccount);document.removeEventListener('visibilitychange',resume);};
 },[verify]);
 async function submit(e){
  e.preventDefault();B(true);N('');
  try{
   if(mode==='register'){const signed=await auth.register(email.trim(),password);if(signed)await verify();else N('Check your email to confirm your account and access Goodstuff Work.');}
   else if(mode==='reset'){await auth.resetEmail(email.trim());N('If the account exists, a password reset link has been sent.');}
   else if(mode==='password'){await auth.changePassword(password);recovery.current=false;M('login');N('Password updated.');await verify();}
   else{await auth.login(email.trim(),password);await verify();}
  }catch(error){N(error.message);}finally{B(false);P('');}
 }
 async function signOut(){A(false);recovery.current=false;S('login');T(null);M('login');N('');await auth.closeHostSession();await auth.logout();}
 if(state==='ready')return <>{children}
  {admin&&(status?.administrator?<AdminUsers onClose={()=>A(false)} onLogout={signOut}/>:<div className="work-account-menu"><strong>Account</strong><button onClick={signOut}>Log out</button><button onClick={()=>A(false)}>Close</button></div>)}</>;
 return <>{host&&window.workbenchDesktop?.customTitleBar&&<div className="window-titlebar auth-titlebar"><span>Goodstuff-Work</span></div>}
 <WorkAuthScreen state={state} status={status} mode={mode} setMode={next=>{M(next);N('');P('');}}
  email={email} setEmail={E} password={password} setPassword={P} message={message} busy={busy}
  submit={submit} verify={verify} signOut={signOut}/></>;
}
