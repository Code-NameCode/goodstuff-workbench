const pending=new Map();
let sequence=0;

if(typeof window!=='undefined')window.goodstuffNativeResponse=(id,status,contentType,body,error)=>{
 const request=pending.get(id);if(!request)return;
 pending.delete(id);
 request.signal?.removeEventListener('abort',request.abort);
 if(error){request.reject(Error(error));return;}
 try{
  const bytes=Uint8Array.from(atob(body),character=>character.charCodeAt(0));
  request.resolve(new Response(bytes,{status,headers:{'content-type':contentType||'application/json'}}));
 }catch(failure){request.reject(failure);}
};

export function androidProviderFetch(input,options={}){
 if(!window.GoodstuffNetwork)return fetch(input,options);
 const url=String(input instanceof Request?input.url:input);
 if(!url.startsWith('https://opencode.ai/inference/go/'))return fetch(input,options);
 return new Promise((resolve,reject)=>{
  const signal=options.signal;
  if(signal?.aborted){reject(signal.reason||Error('Request cancelled.'));return;}
  const id=String(++sequence);
  const abort=()=>{pending.delete(id);reject(signal.reason||Error('Request cancelled.'));};
  pending.set(id,{resolve,reject,signal,abort});
  signal?.addEventListener('abort',abort,{once:true});
  const headers=Object.fromEntries(new Headers(options.headers||{}));
  try{window.GoodstuffNetwork.request(id,url,options.method||'GET',JSON.stringify(headers),options.body||'');}
  catch(error){pending.delete(id);signal?.removeEventListener('abort',abort);reject(error);}
 });
}
