import {workAuthRequest,workAccess} from '../shared/work-auth-config.mjs';

const storageKey='goodstuff-work-auth-v1';
let session=null,refreshing=null,loaded=false;
async function read(){
 if(window.workbenchDesktop?.readWorkSession)return window.workbenchDesktop.readWorkSession();
 if(window.GoodstuffAuthStorage)return window.GoodstuffAuthStorage.read();
 return localStorage.getItem(storageKey);
}
async function write(value){
 const text=value?JSON.stringify(value):'';
 if(window.workbenchDesktop?.writeWorkSession)await window.workbenchDesktop.writeWorkSession(text);
 else if(window.GoodstuffAuthStorage)window.GoodstuffAuthStorage.write(text);
 else if(text)localStorage.setItem(storageKey,text);
 else localStorage.removeItem(storageKey);
 session=value;
}
function normalize(data){
 if(!data?.access_token||!data?.refresh_token)throw Error('The account service did not return a session.');
 return {...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+(data.expires_in||3600)};
}
export async function loadSession(){
 if(!loaded){const raw=await read();try{session=raw?JSON.parse(raw):null;}catch{session=null;}loaded=true;}
 return session;
}
export async function acceptSession(data){await write(normalize(data));return session;}
export async function currentToken(){
 await loadSession();if(!session)throw Error('Please sign in.');
 if(session.expires_at>Date.now()/1000+60)return session.access_token;
 if(!refreshing)refreshing=(async()=>{
  try{const data=await workAuthRequest('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:session.refresh_token}});
   await acceptSession(data);return session.access_token;
  }catch(e){if(e.status===400||e.status===401||e.status===403)await write(null);throw e;}
  finally{refreshing=null;}
 })();
 return refreshing;
}
export function callbackUrl(){
 return window.GoodstuffAuthStorage?'goodstuffwork://auth/callback':location.origin+location.pathname+'?work_auth=callback';
}
export async function login(email,password){
 return acceptSession(await workAuthRequest('/auth/v1/token?grant_type=password',{body:{email,password}}));
}
export async function register(email,password){
 const data=await workAuthRequest('/auth/v1/signup?redirect_to='+encodeURIComponent(callbackUrl()),{body:{email,password}});
 if(data?.access_token)await acceptSession(data);
 return !!data?.access_token;
}
export function resetEmail(email){
 return workAuthRequest('/auth/v1/recover?redirect_to='+encodeURIComponent(callbackUrl()),{body:{email}});
}
export async function changePassword(password){
 const token=await currentToken();
 await workAuthRequest('/auth/v1/user',{token,method:'PUT',body:{password}});
}
export async function accessStatus(){return workAccess(await currentToken());}
export async function rpc(name,body={}){
 return workAuthRequest('/rest/v1/rpc/'+name,{token:await currentToken(),body});
}
export async function logout(){
 const token=session?.access_token;
 await write(null);
 if(token)try{await workAuthRequest('/auth/v1/logout?scope=local',{token});}catch{}
}
export async function consumeCallback(raw=location.href){
 let url;try{url=new URL(raw);}catch{return null;}
 const native=url.protocol==='goodstuffwork:'&&url.hostname==='auth'&&url.pathname==='/callback';
 const web=url.origin===location.origin&&url.searchParams.get('work_auth')==='callback';
 if(!native&&!web)return null;
 const params=new URLSearchParams(url.hash.slice(1));
 const error=params.get('error_description')||url.searchParams.get('error_description');
 if(error)throw Error(error);
 const access_token=params.get('access_token'),refresh_token=params.get('refresh_token');
 if(!access_token||!refresh_token)return null;
 await acceptSession({access_token,refresh_token,expires_in:Number(params.get('expires_in'))||3600});
 if(web)history.replaceState(null,'',url.pathname);
 return params.get('type')==='recovery'?'recovery':'signed-in';
}
export async function hostSession(){
 const token=await currentToken();
 const r=await fetch('/api/work-auth/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
 if(!r.ok)throw Error('The local host could not verify this account.');
}
export async function closeHostSession(){try{await fetch('/api/work-auth/logout',{method:'POST'});}catch{}}
