const pending=new Map();
let sequence=0;

function finish(id,error){
 const request=pending.get(id);if(!request)return;
 pending.delete(id);
 request.signal?.removeEventListener('abort',request.abort);
 if(error){
  const failure=Error(error);
  if(request.stream)request.stream.error(failure);
  else request.reject(failure);
 }else if(request.stream)request.stream.close();
 else request.reject(Error('The provider returned no response.'));
}

if(typeof window!=='undefined')window.goodstuffNativeStream=(id,phase,status,type,data)=>{
 const request=pending.get(id);if(!request)return;
 try{
  if(phase==='headers'){
   const noBody=[204,205,304].includes(status);
   const body=noBody?null:new ReadableStream({
    start(controller){request.stream=controller;},
    cancel(){pending.delete(id);request.signal?.removeEventListener('abort',request.abort);window.GoodstuffNetwork.cancel(id);}
   });
   request.resolve(new Response(body,{status,headers:{'content-type':type||'application/json'}}));
   if(noBody){pending.delete(id);request.signal?.removeEventListener('abort',request.abort);}
  }else if(phase==='chunk'){
   const bytes=Uint8Array.from(atob(data),character=>character.charCodeAt(0));
   request.stream?.enqueue(bytes);
  }else if(phase==='end')finish(id);
  else if(phase==='error')finish(id,data||'Provider connection failed.');
 }catch(error){finish(id,error.message);window.GoodstuffNetwork.cancel(id);}
};

export function androidProviderFetch(input,options={}){
 if(!window.GoodstuffNetwork?.cancel)return fetch(input,options);
 const url=String(input instanceof Request?input.url:input);
 if(!url.startsWith('https://opencode.ai/inference/go/'))return fetch(input,options);
 return new Promise((resolve,reject)=>{
  const signal=options.signal;
  if(signal?.aborted){reject(signal.reason||Error('Request cancelled.'));return;}
  const id=String(++sequence);
  const abort=()=>{
   const request=pending.get(id);if(!request)return;
   pending.delete(id);
   const reason=signal.reason||Error('Request cancelled.');
   if(request.stream)request.stream.error(reason);else reject(reason);
   window.GoodstuffNetwork.cancel(id);
  };
  pending.set(id,{resolve,reject,signal,abort});
  signal?.addEventListener('abort',abort,{once:true});
  const headers=Object.fromEntries(new Headers(options.headers||{}));
  try{window.GoodstuffNetwork.request(id,url,options.method||'GET',JSON.stringify(headers),options.body||'');}
  catch(error){finish(id,error.message);}
 });
}
