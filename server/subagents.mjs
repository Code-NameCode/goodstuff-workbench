import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {createAgentStream} from './agent-stream.mjs';
import {startPiTurn} from './pi-engine.mjs';
import {directNodeShim} from './cli-spawn.mjs';

const tool={name:'delegate_research',description:'Ask a read-only subagent to research or review a task. Supply up to eight project-relative text file paths for context. The parent applies changes.',
 inputSchema:{type:'object',properties:{task:{type:'string'},paths:{type:'array',items:{type:'string'},maxItems:8}},required:['task']}};
function stop(child){
 if(!child?.pid)return;
 if(process.platform==='win32'){
  const result=spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:5000,stdio:'ignore'});
  if(result.status!==0)try{child.kill();}catch{}
 }
 else {try{child.kill('SIGTERM');}catch{}}
}
export function createSubagents({safeFile,findProject,providers,runPi=startPiTurn}){
 const grants=new Map();
 function contextFor(projectId,paths){
  if(!paths.length)return '';
  if(!projectId)throw Error('Project files require a project');
  const root=fs.realpathSync(findProject(projectId).path);
  return [...new Set(paths)].map(rel=>{
   if(typeof rel!=='string'||rel.includes('\\')||rel.split('/').some(p=>!p||p.startsWith('.')||/^(?:node_modules|secrets?|credentials|private)$/i.test(p)||/\.(?:key|pem|p12|pfx|env)$/i.test(p)))throw Error('Private paths are unavailable');
   const file=fs.realpathSync(safeFile(projectId,rel)),actual=path.relative(root,file).split(path.sep);
   if(actual.some(p=>p.startsWith('.')||/^(?:node_modules|secrets?|credentials|private)$/i.test(p)||/\.(?:key|pem|p12|pfx|env)$/i.test(p))||actual[0]==='..')throw Error('Private paths are unavailable');
   const stat=fs.statSync(file);
   if(!stat.isFile()||stat.size>12000)throw Error('Context files must be at most 12 KB');
   const bytes=fs.readFileSync(file);if(bytes.includes(0))throw Error('Context must be text');
   return '\n--- '+rel+' ---\n'+bytes.toString('utf8');
  }).join('\n');
 }
 function grant({projectId,agent,model,onEvent}){
  const token=randomBytes(32).toString('base64url'),active=new Set();
  const g={projectId,agent,model,onEvent,active,count:0};grants.set(token,g);
  return {token,close(){grants.delete(token);for(const cancel of active)cancel();}};
 }
 async function delegate(g,args,signal){
  const task=String(args?.task||'').trim(),paths=args?.paths||[];
  if(!task||task.length>8000||!Array.isArray(paths)||paths.length>8)throw Error('Provide a task and up to eight paths');
  if(g.active.size>=3||g.count>=8)throw Error('Subagent budget reached');
  const id=randomUUID();
  const emit=(status,detail='')=>g.onEvent?.({type:'subagent',id,label:'Subagent research',status,detail:detail.slice(0,12000)});
  let context;
  try{context=contextFor(g.projectId,paths);}
  catch(error){emit('failed',task+'\n\n'+error.message);throw error;}
  const controller=new AbortController(),cancel=()=>controller.abort();
  const timer=setTimeout(cancel,120000);timer.unref?.();
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  g.active.add(cancel);g.count++;
  emit('running',task);
  let temp,child,turn;
  const abort=()=>{turn?.kill();stop(child);};
  controller.signal.addEventListener('abort',abort,{once:true});
  try{
   if(controller.signal.aborted)throw Error('Subagent cancelled');
   temp=fs.mkdtempSync(path.join(os.tmpdir(),'goodstuff-research-'));
   const prompt='You are a read-only research reviewer. Do not modify files, run commands, or delegate. Use only the supplied context. Report findings and uncertainty.\n\nTask: '+task+'\n'+context;
   let result='';
   if(g.agent.kind==='pi'){
    const output={text:''},stream=createAgentStream(output,'pi');
    turn=runPi({record:{id,effort:'medium'},project:{path:temp},model:g.model,providers,data:temp,plan:true,childOnly:true,context:Promise.resolve(prompt),onEvent:e=>stream.consume(e)});
    if(controller.signal.aborted)turn.kill();
    await turn.done;result=output.text;
   }else{
    const kind=g.agent.kind,model=g.model;
    if(model&&!/^[\w./:@-]+$/.test(model))throw Error('Unsupported model identifier');
    let args;
    if(kind==='codex')args=['exec','--json','--skip-git-repo-check','--sandbox','read-only',
     '-c','features.shell_tool=false','-c','features.unified_exec=false','-c','features.multi_agent=false',
     ...(model?['--model',model]:[]),'-'];
    else if(kind==='claude')args=['-p','--output-format','stream-json','--verbose','--tools','','--permission-mode','plan',...(model?['--model',model]:[])];
    else if(kind==='gemini')args=['--output-format','stream-json','--approval-mode','plan',...(model?['--model',model]:[])];
    else if(kind==='opencode')args=['run','--format','json','--agent','plan',...(model?['--model',model]:[])];
    else throw Error('This provider has no chat delegation adapter');
    const exe=g.agent.executable,direct=directNodeShim(exe),shim=!direct&&process.platform==='win32'&&/\.(cmd|bat)$/i.test(exe);
    const env={...process.env,OPENCODE_CONFIG_CONTENT:JSON.stringify({permission:{'*':'deny'}})};
    for(const key of Object.keys(env))if(/^(GOODSTUFF_(?:SUBAGENT|BROWSER|TABS)|GEMINI_CLI_SYSTEM_SETTINGS_PATH)/.test(key))delete env[key];
    if(kind==='gemini'){
     let system={};
     const existing=process.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH||(process.platform==='win32'
      ?path.join(process.env.ProgramData||'C:\\ProgramData','gemini-cli','settings.json')
      :process.platform==='darwin'?'/Library/Application Support/GeminiCli/settings.json':'/etc/gemini-cli/settings.json');
     try{system=JSON.parse(fs.readFileSync(existing,'utf8'));}catch{}
     const settings=path.join(temp,'gemini-settings.json');
     fs.writeFileSync(settings,JSON.stringify({...system,experimental:{...system.experimental,enableAgents:false},tools:{...system.tools,core:[],exclude:[
      'run_shell_command','write_file','replace','read_file','read_many_files','glob','grep_search','web_fetch','google_web_search']},
      mcp:{...system.mcp,allowed:[]}}),{mode:0o600});
     env.GEMINI_CLI_SYSTEM_SETTINGS_PATH=settings;
    }
    child=spawn(direct?.executable||(shim?'cmd.exe':exe),direct?[...direct.args,...args]:shim?['/d','/s','/c','""'+exe+'" '+args.map(a=>'"'+a.replaceAll('"','""')+'"').join(' ')+'"']:args,
     {cwd:temp,env,windowsHide:true,windowsVerbatimArguments:shim,stdio:['pipe','pipe','pipe']});
    const output={text:''},stream=createAgentStream(output,kind);
    await new Promise((resolve,reject)=>{
     let buffer='',size=0,stderr='';
     child.stdout.on('data',chunk=>{
      size+=chunk.length;if(size>1_000_000){cancel();return;}
      buffer+=chunk.toString('utf8');let at;
      while((at=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,at);buffer=buffer.slice(at+1);try{stream.consume(JSON.parse(line));}catch{}}
     });
     child.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-2000);});
     child.on('error',reject);
     child.on('close',code=>{try{stream.consume(JSON.parse(buffer));}catch{};code===0?resolve():reject(Error(stderr||'Subagent exited with code '+code));});
     child.stdin.on('error',()=>{});child.stdin.end(prompt);
    });
    result=output.text;
   }
   if(controller.signal.aborted)throw Error('Subagent cancelled or timed out');
   if(!result.trim())throw Error('Subagent returned no findings');
   result=result.slice(0,64000);emit('completed',task+'\n\n'+result);return result;
  }catch(error){emit('failed',task+'\n\n'+error.message);throw error;}
  finally{
   clearTimeout(timer);signal?.removeEventListener('abort',cancel);controller.signal.removeEventListener('abort',abort);g.active.delete(cancel);
   if(temp)try{
    const resolved=path.resolve(temp),base=path.resolve(os.tmpdir());
    if(path.dirname(resolved)===base&&path.basename(resolved).startsWith('goodstuff-research-'))
     fs.rmSync(resolved,{recursive:true,force:true,maxRetries:3,retryDelay:100});
   }catch{}
  }
 }
 async function call(token,args,signal){const g=grants.get(token);if(!g)throw Error('Delegation access expired');return delegate(g,args,signal);}
 function has(token){return grants.has(token);}
 async function rpc(token,message){
  if(!has(token))throw Error('Delegation access expired');
  const {id,method,params}=message;
  if(id===undefined)return null;
  let result;
  if(method==='initialize')result={protocolVersion:params?.protocolVersion||'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'goodstuff-subagents',version:'1.0.0'}};
  else if(method==='ping')result={};
  else if(method==='tools/list')result={tools:[tool]};
  else if(method==='tools/call'){
   if(params?.name!==tool.name)throw Error('Unknown delegation tool');
   try{result={content:[{type:'text',text:await call(token,params.arguments)}]};}
   catch(e){result={isError:true,content:[{type:'text',text:e.message}]};}
  }else return {jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}};
  return {jsonrpc:'2.0',id,result};
 }
 return {grant,call,has,rpc};
}
