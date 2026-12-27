export function githubAgentTools(Type,client){
 const result=data=>({content:[{type:'text',text:JSON.stringify(data)}],details:{}});
 return [
  {name:'github_search_repositories',label:'Search GitHub',description:'Search accessible GitHub repositories.',parameters:Type.Object({query:Type.Optional(Type.String()),cursor:Type.Optional(Type.String())}),
   execute:async(_id,args,signal)=>result(await client.browse(args.query,args.cursor,signal))},
  {name:'github_read_repository',label:'Read GitHub repository',description:'Read repository details, README, open issues and pull requests.',parameters:Type.Object({repository:Type.String()}),
   execute:async(_id,args,signal)=>result(await client.read(args.repository,signal))},
  {name:'github_read_file',label:'Read GitHub file',description:'Read a file or list a directory in an accessible GitHub repository.',parameters:Type.Object({repository:Type.String(),path:Type.String()}),
   execute:async(_id,args,signal)=>result(await client.file(args.repository,args.path,signal))}
 ];
}
