const cleanRepo=value=>{
 const repo=String(value||'').replace(/^https:\/\/github\.com\//i,'').replace(/\.git$/i,'').replace(/\/$/,'');
 if(!/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(repo)||['.','..'].includes(repo.split('/')[1]))throw Error('Enter a valid owner/repository.');
 return repo;
};
export function githubConnector(token){
 if(!token||typeof token!=='string'||token.length>4096||/[\r\n]/.test(token))throw Error('Enter a valid GitHub token.');
 async function get(path,signal){
  const r=await fetch('https://api.github.com'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)});
  if(!r.ok)throw Error(r.status===401?'GitHub rejected the token.':('GitHub returned HTTP '+r.status+'. Check token permissions and repository access.'));
  return {data:await r.json(),next:r.headers.get('link')?.includes('rel="next"')||false};
 }
 function page(cursor){if(!cursor)return 1;if(!/^\d{1,4}$/.test(String(cursor))||Number(cursor)<1)throw Error('Invalid page.');return Number(cursor);}
 function repoItem(r){return {id:r.full_name,title:r.full_name,subtitle:r.description||((r.private?'Private':'Public')+' repository'),url:r.html_url};}
 return {
  async account(signal){const {data}=await get('/user',signal);return {login:data.login,avatarUrl:data.avatar_url};},
  async browse(query='',cursor='',signal){
   const n=page(cursor),q=String(query).slice(0,200).trim();
   const path=q?'/search/repositories?'+new URLSearchParams({q,per_page:'30',page:String(n)}):'/user/repos?'+new URLSearchParams({per_page:'30',page:String(n),sort:'updated',affiliation:'owner,collaborator,organization_member'});
   const {data,next}=await get(path,signal);return {items:(q?data.items||[]:data).map(repoItem),next:next?String(n+1):null};
  },
  async read(repo,signal){
   repo=cleanRepo(repo);const base='/repos/'+repo;
   const {data:r}=await get(base,signal);
   const optional=async p=>{try{return (await get(base+p,signal)).data;}catch(e){if(signal?.aborted)throw e;return null;}};
   const [readme,issues,pulls]=await Promise.all([optional('/readme'),optional('/issues?state=open&per_page=10'),optional('/pulls?state=open&per_page=10')]);
   const body=readme?.content?decodeContent(readme.content):'';
   return {title:r.full_name,url:r.html_url,text:JSON.stringify({description:r.description,defaultBranch:r.default_branch,openIssues:r.open_issues_count,
    issues:Array.isArray(issues)?issues.filter(i=>!i.pull_request).map(summary):[],pullRequests:Array.isArray(pulls)?pulls.map(summary):[],readme:body.slice(0,35000)},null,2)};
  },
  async file(repo,filePath,signal){
   repo=cleanRepo(repo);const parts=String(filePath||'').split('/');
   if(!parts.length||parts.some(p=>!p||p==='.'||p==='..'||/[\x00-\x1f\\]/.test(p)))throw Error('Enter a relative repository file path.');
   const {data}=await get('/repos/'+repo+'/contents/'+parts.map(encodeURIComponent).join('/'),signal);
   if(Array.isArray(data))return {entries:data.slice(0,100).map(x=>({name:x.name,path:x.path,type:x.type}))};
   return {path:data.path,url:data.html_url,text:data.encoding==='base64'?decodeContent(data.content||'').slice(0,60000):'File content unavailable.'};
  }
 };
}
function summary(i){return {number:i.number,title:i.title,url:i.html_url,body:(i.body||'').slice(0,1500)};}
function decodeContent(s){try{return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));}catch{return '';}}
