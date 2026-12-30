import React,{useId,useState} from 'react';
import {ArrowRight,Check,ChevronRight,Code2,Eye,EyeOff,Folder,KeyRound,LockKeyhole,Monitor,MessageSquare,PanelLeft,ShieldCheck} from 'lucide-react';

function Brand(){
 const gradient='auth-mark-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 return <div className="auth-brand" aria-label="Goodstuff Work">
  <svg viewBox="0 4 84 84" aria-hidden="true"><defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="#42dca0"/><stop offset="1" stopColor="#008957"/></linearGradient></defs><g fill={'url(#'+gradient+')'}><path d="M42 12C22 12 8 26 8 46s14 34 34 34c16 0 28-10 32-24H58c-3 8-9 12-16 12-12 0-20-8-20-22s8-22 20-22c8 0 14 4 16 12h16c-4-14-16-24-32-24"/><rect x="48" y="40" width="28" height="12" rx="3"/></g></svg>
  <span>Goodstuff <b>Work</b></span>
 </div>;
}

function WorkspaceIllustration(){
 return <div className="auth-illustration" aria-hidden="true">
  <div className="auth-mini-window">
   <div className="auth-mini-bar"><span className="auth-mini-dots"><i/><i/><i/></span><span>Workspace</span><PanelLeft size={13}/></div>
   <div className="auth-mini-body"><div className="auth-mini-side"><span><Folder size={14}/> Projects</span><span><MessageSquare size={14}/> Sessions</span><span><Code2 size={14}/> Files</span></div>
    <div className="auth-mini-content"><div className="auth-mini-title">New session</div><div className="auth-mini-line long"/><div className="auth-mini-line"/>
     <div className="auth-mini-context"><Code2 size={14}/><span>Project context</span><Check size={13}/></div>
    </div>
   </div>
  </div>
 </div>;
}

export default function WorkAuthScreen({state,status,mode,setMode,email,setEmail,password,setPassword,message,busy,submit,verify,signOut}){
 const [visible,setVisible]=useState(false);
 const title=state==='loading'?'Verifying your account':state==='offline'?'Verification unavailable':state==='pending'?(status?.banned?'Account suspended':'Approval required'):mode==='register'?'Create an account':mode==='reset'?'Reset password':mode==='password'?'Choose a new password':'Sign in';
 const description=state==='loading'?'Checking your account access.':state==='offline'?'Connect to the internet and try again.':state==='pending'?(status?.banned?'Your access is suspended'+(status.ban_until?' until '+new Date(status.ban_until).toLocaleString():' indefinitely')+'.':'An administrator must approve your account before you can continue.'):mode==='register'?'Create your Goodstuff Work account to get started.':mode==='reset'?'Enter your email and we’ll send you a reset link.':mode==='password'?'Set a new password for your account.':'Access your Goodstuff Work workspace.';
 function changeMode(next){setVisible(false);setMode(next);}
 return <main className="work-auth-screen"><div className="auth-shell">
  <section className="auth-intro" aria-label="Goodstuff Work">
   <Brand/>
   <div className="auth-intro-content"><h2>Your AI workspace</h2><p>Bring your projects, conversations and tools together in one local workspace.</p></div>
   <WorkspaceIllustration/>
   <div className="auth-intro-footer"><Monitor size={16}/> <span>Workspace data stays on your device</span></div>
  </section>
  <section className="auth-form-panel" aria-label="Account access"><div className="auth-form-inner">
   <div className="auth-mobile-brand"><Brand/></div>
   <div className="auth-heading-icon" aria-hidden="true">{state==='pending'?<ShieldCheck size={21}/>:mode==='reset'||mode==='password'?<KeyRound size={21}/>:<LockKeyhole size={21}/>}</div>
   <h1>{title}</h1><p className="auth-description">{description}</p>
   {state==='loading'?<p className="auth-message" role="status">Please wait…</p>:state==='offline'?<>
    {message&&<p className="auth-message" role="alert">{message}</p>}
    <button className="auth-primary" onClick={verify}>Retry <ArrowRight size={16}/></button><button className="auth-link auth-secondary" onClick={signOut}>Log out</button>
   </>:state==='pending'?<>
    <button className="auth-primary" onClick={verify}>Check again <ArrowRight size={16}/></button><button className="auth-link auth-secondary" onClick={signOut}>Log out</button>
   </>:<>
    <form onSubmit={submit}>
     {mode!=='password'&&<label className="auth-field">Email address<input type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={e=>setEmail(e.target.value)}/></label>}
     {mode!=='reset'&&<div className="auth-field"><div className="auth-label-row"><label htmlFor="work-password">Password</label>{mode==='login'&&<button type="button" className="auth-link" onClick={()=>changeMode('reset')}>Forgot password?</button>}</div>
      <div className="auth-password"><input id="work-password" type={visible?'text':'password'} autoComplete={mode==='login'?'current-password':'new-password'} minLength={6} required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-label={visible?'Hide password':'Show password'} aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>
     </div>}
     <button className="auth-primary" disabled={busy}>{busy?'Please wait…':mode==='register'?'Register':mode==='reset'?'Send reset link':mode==='password'?'Update password':'Sign in'}<ArrowRight size={16}/></button>
    </form>
    <div className="auth-switch">{mode==='login'?<>New to Goodstuff Work? <button className="auth-link" onClick={()=>changeMode('register')}>Register <ChevronRight size={14}/></button></>:<button className="auth-link" onClick={()=>changeMode('login')}>Back to sign in</button>}</div>
   </>}
   {message&&state!=='offline'&&<p className="auth-message" role="status">{message}</p>}
  </div></section>
 </div></main>;
}
