// Public Supabase project configuration. The publishable key is safe for clients.
export const workAuthConfig={
 url:'https://diwtjaovzjvwsytgtgna.supabase.co',
 key:'sb_publishable_edzouesIvzjw9E4i_-4Nqg_WfGu8yZh'
};
export async function workAuthRequest(path,{token,method='POST',body,fetcher=fetch}={}){
 const response=await fetcher(workAuthConfig.url+path,{
  method,headers:{apikey:workAuthConfig.key,'Content-Type':'application/json',
   ...(token?{Authorization:'Bearer '+token}:{})},
  ...(body!==undefined?{body:JSON.stringify(body)}:{}),
  signal:AbortSignal.timeout(15000)
 });
 const text=await response.text();let data;
 try{data=text?JSON.parse(text):null;}catch{throw Error('The account service returned an invalid response.');}
 if(!response.ok){const error=Error(data?.msg||data?.message||data?.error_description||'Account service request failed.');error.status=response.status;throw error;}
 return data;
}
export function workAccess(token,fetcher=fetch){
 return workAuthRequest('/rest/v1/rpc/work_access_status',{token,body:{},fetcher});
}
