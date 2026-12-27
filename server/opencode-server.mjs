// OpenCode 2 exposes token and tool deltas through its local event stream.
export function createOpenCodeServer({child,session,project,context,plan,model,password,emit,fail,stop}){
 const controller=new AbortController();
 const headers={Authorization:'Basic '+Buffer.from('opencode:'+password).toString('base64'),'Content-Type':'application/json'};
 let started=false,finished=false,closed=false,base='',timer;
 const permissions=new Set();
 const error=message=>{if(closed||finished)return;finished=true;fail(message);stop();};
 async function request(path,method='GET',body){
  const response=await fetch(base+path,{method,headers,signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok)throw Error('OpenCode request failed ('+response.status+'): '+(await response.text()).slice(0,500));
  // OpenCode returns 204 for model/agent changes and permission replies.
  // Some versions also return an empty 200 response for these operations.
  const bodyText=await response.text();
  if(!bodyText.trim())return null;
  try{return JSON.parse(bodyText);}catch{throw Error('OpenCode returned an invalid JSON response for '+path+'.');}
 }
 async function listen(){
  try{
   const ref=model&&model.includes('/')?{providerID:model.slice(0,model.indexOf('/')),id:model.slice(model.indexOf('/')+1)}:null;
   if(!session.remoteId){
    const result=await request('/api/session','POST',{title:session.title,location:{directory:project.path},...(plan?{agent:'plan'}:{}),...(ref?{model:ref}:{})});
    session.remoteId=result?.data?.id;
    if(!session.remoteId)throw Error('OpenCode did not return a session ID.');
   }else{
    const id=encodeURIComponent(session.remoteId);
    if(ref)await request('/api/session/'+id+'/model','POST',{model:ref});
    await request('/api/session/'+id+'/agent','POST',{agent:plan?'plan':'build'});
   }
   const response=await fetch(base+'/api/event',{headers,signal:controller.signal});
   if(!response.ok||!response.body)throw Error('OpenCode event stream is unavailable.');
   const reading=readEvents(response.body);
   await request('/api/session/'+encodeURIComponent(session.remoteId)+'/prompt','POST',{text:await context});
   await reading;
  }catch(e){if(!controller.signal.aborted)error(e.message);}
 }
 async function readEvents(body){
  const reader=body.getReader(),decoder=new TextDecoder();let buffer='';
  try{
   while(!controller.signal.aborted){
    const {value,done}=await reader.read();if(done)break;
    buffer+=decoder.decode(value,{stream:true}).replaceAll('\r','');
    let at;
    while((at=buffer.indexOf('\n\n'))>=0){
     const frame=buffer.slice(0,at);buffer=buffer.slice(at+2);
     const raw=frame.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
     if(!raw)continue;
     let e;try{e=JSON.parse(raw);}catch{continue;}
     if(typeof e==='string'){try{e=JSON.parse(e);}catch{continue;}}
     if(e.data?.sessionID!==session.remoteId)continue;
     if(e.type==='permission.asked')permissions.add(e.data.id);
     if(e.type==='permission.replied')permissions.delete(e.data.requestID);
     emit(e);
     if(e.type==='session.execution.failed'){error(e.data.error?.message||JSON.stringify(e.data.error||'OpenCode failed'));return;}
     if(e.type==='session.execution.interrupted'){error('OpenCode execution interrupted.');return;}
     if(e.type==='session.execution.succeeded'){finished=true;stop();return;}
    }
   }
   if(!finished&&!closed)error('OpenCode event stream closed before the turn finished.');
  }catch(e){if(!controller.signal.aborted)error(e.message);}
  finally{try{await reader.cancel();}catch{}}
 }
 let log='';
 child.stdout.on('data',chunk=>{
  if(started)return;
  log=(log+chunk.toString()).slice(-4000);
  const match=log.match(/http:\/\/127\.0\.0\.1:\d+/);
  if(match){started=true;base=match[0];clearTimeout(timer);void listen();}
 });
 timer=setTimeout(()=>error('OpenCode server did not start. Check the OpenCode installation.'),15000);
 child.once('close',()=>{closed=true;clearTimeout(timer);controller.abort();});
 async function replyPermission(id,decision){
  if(!permissions.has(id)||!['once','reject'].includes(decision))throw Error('This permission request is no longer pending.');
  await request('/api/session/'+encodeURIComponent(session.remoteId)+'/permission/'+encodeURIComponent(id)+'/reply','POST',{decision});
  permissions.delete(id);
 }
 return {replyPermission,get finished(){return finished;}};
}
