import {useCallback,useEffect,useState} from 'react';

export function useSoloDev(api,subscribe){
 const [status,setStatus]=useState({enabled:false,revision:0}),[error,setError]=useState('');
 const refresh=useCallback(()=>api('solo-dev/status').then(value=>{setStatus(value);setError('');return value;}).catch(e=>{setError(e.message);throw e;}),[api]);
 useEffect(()=>{
  const update=()=>{void refresh().catch(()=>{});};
  update();
  const unsubscribe=subscribe(message=>{
   if(message.type==='solo-dev.changed')setStatus(message.payload);
   if(message.type==='socket.open')update();
  });
  window.addEventListener('online',update);
  return()=>{unsubscribe();window.removeEventListener('online',update);};
 },[refresh,subscribe]);
 async function mutate(action,input,revision=status.revision){
  try{
   const result=await api('solo-dev','POST',{...input,operation:input.action,action,revision});
   setStatus({enabled:result.enabled,revision:result.revision});setError('');return result;
  }catch(e){await refresh().catch(()=>{});throw e;}
 }
 return {status,error,mutate};
}
