import {startServer as startHost} from '../server/index.mjs';

export async function authenticateWorkPage(page){
 await page.addInitScript(()=>localStorage.setItem('goodstuff-work-auth-v1',JSON.stringify({
  access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600
 })));
 await page.route('https://diwtjaovzjvwsytgtgna.supabase.co/**',route=>route.fulfill({
  status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},
  body:JSON.stringify({allowed:true,administrator:false})
 }));
}

// Existing host integration tests exercise workspace behavior with a verified account.
// Authentication and denial paths are covered separately in work-auth.test.mjs.
export function startServer(port){
 const workAuth={
  async verify(req){
   const host=String(req.headers.host||''),origin=req.headers.origin;
   try{if(origin&&new URL(origin).host!==host)return false;}catch{return false;}
   if(/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host))return true;
   return /(?:^|;\s*)wb_device=/.test(req.headers.cookie||'')
    ||Boolean(process.env.WORKBENCH_TOKEN&&req.headers.authorization==='Bearer '+process.env.WORKBENCH_TOKEN);
  },
  active:()=>true,recheck:async()=>{},sameOrigin:()=>true,close:()=>{},
  establish:async()=>{}
 };
 return startHost(port,{workAuth});
}
