import http from 'node:http';
import {createWorkAuth} from './work-auth.mjs';
import {pipeline as pipelineBackup} from 'node:stream/promises';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { execFile, spawn, spawnSync } from 'node:child_process';
import {StringDecoder} from 'node:string_decoder';
import {createAgentStream} from './agent-stream.mjs';
import {createCodexRpc} from './codex-rpc.mjs';
import {createOpenCodeServer} from './opencode-server.mjs';
import {createAgentBrowser} from './agent-browser.mjs';
import {createCustomTabs} from './custom-tabs.mjs';
import {createTabToolTransport} from './custom-tab-tools.mjs';
import {generateCustomTab} from './custom-tab-generate.mjs';
import {browserProviderConfig} from './browser-provider-config.mjs';
import {createPiProviders} from './pi-providers.mjs';
import {startPiTurn} from './pi-engine.mjs';
import {createMcpManager} from './mcp-client.mjs';
import {linkedContext,promptLinks,socialReply} from './prompt-links.mjs';
import {captureTarget} from './page-capture.mjs';
import { WebSocketServer, WebSocket } from 'ws';
import * as pty from 'node-pty';
import {createChatFiles} from './chat-files.mjs';
import {createPollinationsImages,saveProjectImage,ImageRequestError} from './pollinations-images.mjs';
import {openLocalFile} from './open-local-file.mjs';
import {createProjectPreviews} from './project-preview.mjs';
import {createProjectContext} from './project-context.mjs';
import {createProjectMemory} from './project-memory.mjs';
import {maxReferenceFileMB,projectReferenceFile,referenceFileLimit,validReferenceFileMB} from './reference-files.mjs';
import {createCouncil,collectCouncilContext} from './council.mjs';
import {createDeepResearch,researchAgents} from './deep-research.mjs';
import {researchBundle} from './research-export.mjs';
import {createResearchSearch} from './research-search.mjs';
import {createLibrary} from './library.mjs';
import {createProfileBackup,applyPendingProfileRestore} from './profile-backup.mjs';
import {createSoloDev} from './solo-dev.mjs';
import {invoicePdf} from './solo-dev-invoice-pdf.mjs';
import {createCustomAgents} from './custom-agents.mjs';
import {createArtifactPreviews} from './artifact-preview.mjs';
import {styledExport} from './styled-export.mjs';
import {createSubagents} from './subagents.mjs';
import {directNodeShim} from './cli-spawn.mjs';
import {projectOverview} from './project-overview.mjs';
import {githubRepository,githubItems} from './github.mjs';
import {publishRepository,gitCommand,githubGitEnvironment} from './github-publish.mjs';
import {browseFolders,existingFolder,cloneProject,updateGitOrigin,inspectProjectFolder} from './project-sources.mjs';
import {connectionService} from './connections.mjs';
import {createWorkspace,digest} from './workspace.mjs';
import {createFileManagement} from './file-management.mjs';
import {createMobilePairing} from './mobile-pairing.mjs';
import {createPair} from './pair.mjs';
import {pdfPath,pdfPageText,pdfPageImage} from './pdf.mjs';
import {createTriggers} from './triggers.mjs';
import {createSelfEdit} from './self-edit.mjs';
import {validModel,projectFiles,skillsFor,expandContext,modelsFor} from './composer.mjs';
import {createManagedSkills} from './managed-skills.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const data=process.env.WORKBENCH_DATA || path.join(os.homedir(),'.workbench');
applyPendingProfileRestore(data);
fs.mkdirSync(data,{recursive:true});
const profileBackup=createProfileBackup(data);
const dbFile=path.join(data,'workspace.json');
const logosDir=path.join(data,'project-logos');
const mobilePairing=createMobilePairing(data);
const soloDev=createSoloDev(data);
const connections=connectionService(data,{onChange:()=>broadcast('connections',connections.list())});
const piProviders=createPiProviders(data);
const mcp=createMcpManager({data});
const id=()=>randomUUID();
const now=()=>new Date().toISOString();
const codexRpcSupport=new Map();
const openCodeVersions=new Map();
function supportsOpenCodeServer(executable){
 if(!openCodeVersions.has(executable)){
  const shim=process.platform==='win32'&&/\.(cmd|bat)$/i.test(executable);
  const result=spawnSync(shim?'cmd.exe':executable,shim?['/d','/s','/c','""'+executable+'" --version"']:['--version'],{encoding:'utf8',timeout:3000,windowsHide:true,windowsVerbatimArguments:shim});
  openCodeVersions.set(executable,Number((result.stdout||'').match(/\bv?(\d+)\./i)?.[1]||0)>=2);
 }
 return openCodeVersions.get(executable);
}
function supportsCodexRpc(executable){
 if(!codexRpcSupport.has(executable)){
  const shim=process.platform==='win32'&&/\.(cmd|bat)$/i.test(executable);
  const result=spawnSync(shim?'cmd.exe':executable,shim?['/d','/s','/c','""'+executable+'" app-server --help"']:['app-server','--help'],{encoding:'utf8',timeout:3000,windowsHide:true,windowsVerbatimArguments:shim});
  codexRpcSupport.set(executable,result.status===0&&/--listen|--stdio/.test(result.stdout||''));
 }
 return codexRpcSupport.get(executable);
}
const specs=[
 {id:'pi',name:'Pi',kind:'pi'},
 {id:'codex',name:'Codex',cmd:'codex',kind:'codex'},
 {id:'claude',name:'Claude Code',cmd:'claude',kind:'claude'},
 {id:'gemini',name:'Gemini CLI',cmd:'gemini',kind:'gemini'},
 {id:'opencode',name:'OpenCode',cmd:'opencode',kind:'opencode'},
 {id:'hermes',name:'Hermes',cmd:'hermes',kind:'terminal'}
];
function load(){
 if(fs.existsSync(dbFile)) return JSON.parse(fs.readFileSync(dbFile,'utf8'));
 return {projects:[],sessions:[],schedules:[],tabs:[],settings:{},connections:[]};
}
let db=load();
const customAgents=createCustomAgents(db,()=>changed());
for(const s of db.sessions)if(s.status==='running'){
 s.status='interrupted';
 if(s.imageGenerating){
  delete s.imageGenerating;
  const image=s.messages.findLast(m=>m.imageGeneration?.status==='running');
  if(image){image.imageGeneration.status='failed';image.text='Image generation was interrupted. You can reuse the prompt.';}
 }
}
function save(){const start=performance.now(),tmp=dbFile+'.tmp';const json=JSON.stringify(db,null,2);fs.writeFileSync(tmp,json);fs.renameSync(tmp,dbFile);globalThis.workbenchDiagnostic?.('workspace.save',{durationMs:Math.round(performance.now()-start),bytes:Buffer.byteLength(json)});}
save();
const clients=new Set(), runs=new Map(), terminals=new Map();
function broadcast(type,payload){const start=performance.now(),msg=JSON.stringify({type,payload});for(const ws of clients)if(ws.readyState===WebSocket.OPEN)ws.send(msg);globalThis.workbenchDiagnostic?.('socket.broadcast',{durationMs:Math.round(performance.now()-start),bytes:Buffer.byteLength(msg),clients:clients.size});}
let agentBrowserOrigin;
const agentBrowser=createAgentBrowser({
 navigate:(...args)=>globalThis.workbenchBrowser.navigate(...args),
 inspect:(...args)=>globalThis.workbenchBrowser.inspect(...args),
 interact:(...args)=>globalThis.workbenchBrowser.interact(...args),
 captureTab:(...args)=>globalThis.workbenchBrowser.captureTab(...args)
},(type,payload)=>{
 if(type==='browser.agent'){
  const session=db.sessions.find(s=>s.id===payload.sessionId);
  if(session&&session.browserTabId!==payload.id){session.browserTabId=payload.id;changed();}
 }
 broadcast(type,payload);
});
function clientState(){
 const {managedSkills,projectContext,projectMemory,councils,...state}=db;
 const archived=new Set(db.projects.filter(project=>project.archivedAt).map(project=>project.id));
 const visible={...state,projects:db.projects.filter(project=>!archived.has(project.id)),archivedProjects:db.projects.filter(project=>archived.has(project.id)).map(project=>({id:project.id,name:project.name,path:project.path,description:project.description,archivedAt:project.archivedAt,created:project.created,pinned:project.pinned,appearance:project.appearance,githubPublishRepo:project.githubPublishRepo,sessionCount:db.sessions.filter(session=>session.projectId===project.id).length,scheduleCount:db.schedules.filter(schedule=>schedule.projectId===project.id).length,triggerCount:(db.triggers||[]).filter(trigger=>trigger.projectId===project.id).length,recentSessions:db.sessions.filter(session=>session.projectId===project.id).sort((a,b)=>String(b.updated).localeCompare(String(a.updated))).slice(0,6).map(({id,title,status,updated})=>({id,title,status,updated}))}))};
 for(const key of ['sessions','schedules','triggers','jobs','inbox','references','edits','tabs','customTabs'])if(Array.isArray(state[key]))visible[key]=state[key].filter(item=>!archived.has(item.projectId));
 // Reference bodies are loaded on demand. They can contain entire source files.
 visible.references=(visible.references||[]).map(({text,...reference})=>reference);
 return visible;
}
function changed(){save();broadcast('state',clientState());}
function publishCompletion(event){
 try{globalThis.workbenchCompletion?.(event);}
 catch(error){console.error('Desktop notification:',error.message);}
}
const managedSkills=createManagedSkills(db,changed);
const availableSkills=(projectPath,includeBuiltin=true)=>skillsFor(projectPath,managedSkills.catalog({builtinSkill:includeBuiltin})).filter(skill=>includeBuiltin||skill.name!=='skills');
function findProject(pid){const p=db.projects.find(x=>x.id===pid);if(!p)throw Error('Project not found');return p;}
function activeProject(pid){const project=findProject(pid);if(project.archivedAt)throw Error('Restore this project before starting new work');return project;}
const customTabs=createCustomTabs({db,activeProject,changed});
const tabTransport=createTabToolTransport(customTabs);
function projectAppearance(value){
 if(value===undefined)return undefined;
 if(value?.type==='default')return {type:'default'};
 if(value?.type==='color'&&/^#[0-9a-f]{6}$/i.test(value.color||''))return {type:'color',color:value.color};
 if(value?.type==='image'&&typeof value.dataUrl==='string'){
  const match=/^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(value.dataUrl);
  if(!match)throw Error('Choose a PNG, JPEG, WebP, or GIF image');
  const bytes=Buffer.from(match[2],'base64');
  if(!bytes.length||bytes.length>500_000)throw Error('Project image must be 500 KB or smaller');
  const mime=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes.subarray(0,3).equals(Buffer.from([255,216,255]))?'image/jpeg':bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'?'image/webp':bytes.toString('ascii',0,4)==='GIF8'?'image/gif':null;
  if(mime!=='image/'+match[1])throw Error('Project image format does not match its file');
  return {type:'image',mime,bytes};
 }
 throw Error('Choose a valid project color or image');
}
function saveProjectAppearance(project,appearance){
 if(appearance===undefined)return;
 fs.mkdirSync(logosDir,{recursive:true});
 const target=path.join(logosDir,project.id);
 if(appearance.type==='image'){
  const temp=target+'.tmp';fs.writeFileSync(temp,appearance.bytes);fs.renameSync(temp,target);
  project.appearance={type:'image',mime:appearance.mime,version:Date.now()};
 }else{
  if(fs.existsSync(target))fs.unlinkSync(target);
  project.appearance=appearance;
 }
}
function safeFile(pid,relative=''){
 const base=fs.realpathSync(findProject(pid).path);
 const target=path.resolve(base,relative);
 if(target!==base&&!target.startsWith(base+path.sep))throw Error('Outside project');
 let existing=target;
 while(!fs.existsSync(existing)){
  // A dangling link can point outside the project when a write creates its target.
  try{fs.lstatSync(existing);throw Error('Invalid path');}
  catch(error){if(error.code!=='ENOENT')throw error;}
  const parent=path.dirname(existing);if(parent===existing)throw Error('Invalid path');existing=parent;
 }
 const real=fs.realpathSync(existing);
 if(real!==base&&!real.startsWith(base+path.sep))throw Error('Outside project');
 return target;
}
function installed(spec){
 if(spec.kind==='pi')return {...spec,installed:true,executable:null};
 const r=spawnSync(process.platform==='win32'?'where.exe':'which',[spec.cmd],{encoding:'utf8',timeout:3000});
 return {...spec,installed:r.status===0,executable:r.status===0?r.stdout.trim().split(/\r?\n/)[0]:null};
}
let agents=specs.map(installed);
const workspace=createWorkspace({db,findProject,safeFile,changed,broadcast});
const artifactPreviews=createArtifactPreviews({findProject,safeFile});
const subagents=createSubagents({findProject,safeFile,providers:piProviders});
const fileManagement=createFileManagement({findProject,activeProject,broadcast,recordFile:workspace.recordFile});
const pair=createPair({db,findProject,safeFile,changed,broadcast});
const selfEdit=createSelfEdit({root,data,db,changed,broadcast,workspace,busy:pid=>db.sessions.some(s=>s.projectId===pid&&runs.has(s.id))});
export function recoverInterface(options){return selfEdit.rollback(options);}
save();
const validEffort=value=>['low','medium','high','xhigh'].includes(value)?value:null;
const chatRetention=12*24*60*60*1000;
const standaloneDirectory=path.join(data,'standalone-chats');
const chatFiles=createChatFiles(data);
const pollinationsImages=createPollinationsImages();
function startImageGeneration(body){
 const prompt=typeof body.prompt==='string'?body.prompt.trim():'';
 if(!prompt||prompt.length>1000)throw new ImageRequestError('Enter an image description of up to 1,000 characters.');
 let session=body.sessionId?db.sessions.find(s=>s.id===body.sessionId):null;
 if(body.sessionId&&!session)throw Error('Session not found.');
 if(session&&runs.has(session.id))throw Error('Session is already running.');
 const projectId=session?session.projectId:body.projectId||null;
 const project=projectId?activeProject(projectId):null;
 if(!session){
  session={id:id(),projectId,agent:body.agent||'pi',model:null,mode:'build',title:prompt.split('\n')[0].slice(0,72),created:now(),updated:now(),messages:[],status:'queued'};
  db.sessions.unshift(session);
 }
 session.messages.push({role:'user',text:prompt,at:now()});
 const output={role:'assistant',text:'',at:now(),imageGeneration:{prompt,status:'running'}};
 session.messages.push(output);
 session.status='running';session.imageGenerating=true;session.cancelled=false;session.updated=now();
 const controller=new AbortController();
 runs.set(session.id,{kill:()=>controller.abort()});changed();
 void (async()=>{
  try{
   const image=await pollinationsImages.generate(prompt,controller.signal);
   if(controller.signal.aborted)throw new ImageRequestError('Image generation cancelled.',499);
   const file=chatFiles.saveGeneratedImage(session,image.bytes,image.extension,now());
   if(project){
    try{activeProject(project.id);file.projectFile=saveProjectImage(project.path,image.bytes,image.extension);}
    catch{output.imageGeneration.warning='The image is in chat history, but could not be saved to the project folder. Check project access and folder permissions.';}
   }
   output.files=[file];output.text='Image generated.';output.imageGeneration.status='completed';session.status='completed';
  }catch(error){
   const cancelled=controller.signal.aborted;
   output.text=cancelled?'Image generation cancelled.':error instanceof ImageRequestError?error.message:'Could not save the generated image.';
   if(error.retryAfter)output.text+=' Retry after about '+error.retryAfter+' seconds.';
   output.imageGeneration.status=cancelled?'cancelled':'failed';
   if(error.retryAfter)output.imageGeneration.retryAfter=error.retryAfter;
   session.status=cancelled?'stopped':'failed';
  }finally{runs.delete(session.id);delete session.imageGenerating;session.updated=now();changed();
   if(session.status==='completed')publishCompletion({kind:'model',id:session.id,title:'Image ready'});}
 })();
 return session;
}
function removePiSession(session){
 if(!/^[a-f0-9-]{36}$/i.test(session.id))return;
 const root=path.resolve(data,'pi-sessions'),dir=path.resolve(root,session.id);
 if(path.dirname(dir)!==root)return;
 fs.rmSync(dir,{recursive:true,force:true});delete session.piSessionFile;
}
const projectContextFiles=createProjectContext({db,data,findProject,safeFile,changed});
const projectMemory=createProjectMemory({db,findProject,changed});
const council=createCouncil({db,changed,providers:piProviders,data,findProject:activeProject,contextFor:(project,question)=>collectCouncilContext({project,question,safeFile,db,projectContext:projectContextFiles,projectMemory})});
const researchSearch=createResearchSearch({data});
const research=createDeepResearch({data,findProject:activeProject,providers:piProviders,search:researchSearch,broadcast,
 onComplete:r=>{
  const title=r.status==='incomplete'?'Research finished with limited evidence':'Research complete';
  publishCompletion({kind:'research',id:r.id,projectId:r.projectId,title});
  workspace.card({projectId:r.projectId,kind:'run',title:title+' · '+r.question,summary:'Your '+r.mode+' research report is ready.',runId:r.id,key:'research:'+r.id});
 },
 onFailure:r=>workspace.card({projectId:r.projectId,kind:'run',title:'Research interrupted · '+r.question,summary:r.error||r.stage,runId:r.id,key:'research:'+r.id+':'+Date.now()})});
const library=createLibrary({data});
function libraryAttachments(ids){
 if(ids==null)return [];
 if(!Array.isArray(ids)||ids.length>12)throw Error('Choose up to 12 Library items');
 return [...new Set(ids)].flatMap(id=>{
  const item=library.get(id),files=[];
  const content=typeof item.content==='string'?item.content:Object.entries(item.content||{}).map(([kind,text])=>'--- '+kind+' ---\n'+text).join('\n');
  if(content)files.push({name:item.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,180)+'.md',bytes:Buffer.from(content)});
  if(item.file){const {metadata,bytes}=library.file(id);files.push({name:metadata.name,bytes});}
  return files;
 });
}

function libraryProjectVisible(id){
 if(!id)return true;
 try{return activeProject(id).kind!=='self';}catch{return false;}
}
function librarySources(kind){
 if(kind==='reports')return research.listAll().filter(r=>r.status==='completed'||r.status==='incomplete')
  .filter(r=>libraryProjectVisible(r.projectId)).map(r=>({id:r.id,title:research.get(r.id).reportDetails?.title||r.question,projectId:r.projectId}));
 if(kind==='council')return (db.councils||[]).filter(c=>c.conclusion&&libraryProjectVisible(c.scopeProjectId))
  .map(c=>({id:c.id,title:c.question,projectId:c.scopeProjectId}));
 throw Error('Unknown source type');
}
function saveLibrarySource(kind,id){
 const source=librarySources(kind).find(s=>s.id===id);if(!source)throw Error('Source is unavailable');
 const existing=library.list(kind).find(i=>i.source?.kind===kind&&i.source?.id===id);if(existing)return library.get(existing.id);
 const item=kind==='reports'?research.get(id):council.get(id);
 return library.save({kind,title:source.title.slice(0,200),content:kind==='reports'?item.report:item.conclusion,
  source:{kind,id,projectId:source.projectId||null,...(kind==='reports'?{mode:item.mode,format:item.template?.format}: {})}});
}
function pruneStandaloneChats(nowMs=Date.now()){
 let dirty=false;
 for(const session of db.sessions){
  if(session.projectId||runs.has(session.id))continue;
  let filesExpired=false;
  try{filesExpired=chatFiles.expire(session,nowMs-chatRetention);}catch(error){console.error('Chat file cleanup:',error.message);}
  if(filesExpired)dirty=true;
  const lastTurn=session.messages.findLast(message=>message.role==='user');
  if(session.remoteId&&(filesExpired||(lastTurn&&Date.parse(lastTurn.at)<=nowMs-chatRetention))){
   delete session.remoteId;dirty=true;
  }
  if(session.piSessionFile&&(filesExpired||(lastTurn&&Date.parse(lastTurn.at)<=nowMs-chatRetention))){
   removePiSession(session);dirty=true;
  }
 }
 if(dirty)changed();
}
function chatAttachments(value){
 if(value==null)return [];
 if(!Array.isArray(value)||value.length>12)throw Error('Attach up to 12 text files');
 return value.map(file=>{
  if(typeof file?.text!=='string'||file.text.length>100000)throw Error('Text attachments must be under 100 KB');
  return {name:String(file.name||'Attachment').slice(0,250),text:file.text};
 });
}
function runSession(session,prompt,options={}){
 const standalone=!session.projectId;
 const project=standalone?{path:path.join(standaloneDirectory,session.id)}:findProject(session.projectId);
 if(!standalone&&!options.headless&&session.mode!=='plan')projectMemory.learn(project.id,prompt,session.id);
 const skillCreate=!options.headless&&/^\s*(?:\/(?:plan|build)\s+)*\/skill(?=\s|$)/i.test(prompt);
 const skillRequest=skillCreate||(!options.headless&&/^\s*(?:\/[a-z0-9_-]+\s+)*\/skills(?=\s|$)/i.test(prompt));
 if(skillCreate&&!prompt.replace(/^\s*(?:\/(?:plan|build)\s+)*\/skill\s*/i,'').trim()){
  session.messages.push({role:'assistant',text:'Describe the skill you want to create, for example `/skill Review pull requests for security issues`. I’ll save it to Settings → Skills.',at:now()});
  session.status='completed';session.updated=now();changed();options.onFinished?.(session);return;
 }
 const greeting=!session.customAgent&&!options.headless&&!options.context&&!options.attachments?.length&&!options.files?.length&&!options.referenceIds?.length&&!skillRequest?socialReply(prompt):null;
 if(greeting){
  session.messages.push({role:'assistant',text:greeting,at:now()});session.status='completed';session.updated=now();changed();options.onFinished?.(session);return;
 }
 const capture=!session.customAgent&&!options.headless&&!options.context&&!options.attachments?.length&&!options.files?.length&&!options.referenceIds?.length&&!skillRequest?captureTarget(prompt,session.messages.slice(0,-1)):null;
 if(capture){
  const browser=globalThis.workbenchBrowser;
  const currentTab=!promptLinks(prompt).length&&browser?.list().find(tab=>tab.id===session.browserTabId);
  const output={role:'assistant',text:'',at:now()};session.messages.push(output);
  if(capture.error&&!currentTab){output.text=capture.error;session.status='completed';session.updated=now();changed();options.onFinished?.(session);return;}
  const controller=new AbortController();
  runs.set(session.id,{kill:()=>controller.abort()});session.status='running';session.updated=now();changed();
  void (async()=>{
   try{
    if(!browser?.screenshot)throw Error('Webpage screenshots require the desktop browser.');
    const target=currentTab?.url||capture.url;
    const bytes=currentTab?Buffer.from(await browser.captureTab(currentTab.id),'base64'):await browser.screenshot(target,controller.signal);
    if(controller.signal.aborted)throw Error('Screenshot cancelled.');
    output.files=[chatFiles.saveCapture(session,bytes,now())];
    output.text='Screenshot captured from '+target+'.';session.status='completed';
   }catch(error){output.text=controller.signal.aborted?'Screenshot cancelled.':'Could not capture the page. '+error.message;session.status=controller.signal.aborted?'stopped':'failed';}
   finally{runs.delete(session.id);session.updated=now();changed();options.onFinished?.(session);}
  })();
  return;
 }
 if(project.kind==='self'&&!skillRequest)try{selfEdit.ensureDraft();}catch(e){session.status='failed';session.messages.push({role:'system',text:e.message,at:now()});changed();options.onFinished?.(session);return;}
 if(project.kind==='self'&&options.headless){session.status='failed';session.messages.push({role:'system',text:'Interface editing requires an interactive session.',at:now()});changed();options.onFinished?.(session);return;}
 const baseline=standalone?null:workspace.snapshot(session.projectId);
 const pending=standalone||options.headless?{text:'',included:{}}:pair.pending(session);
 const finish=()=>{if(standalone){const reply=session.messages.findLast(message=>message.role==='assistant');if(reply){const files=chatFiles.collect(session,now());if(files.length)reply.files=[...(reply.files||[]),...files];}}if(!standalone&&session.status==='completed')pair.delivered(session,pending.included);changed();
  if(!options.headless&&session.status==='completed')publishCompletion({kind:'model',id:session.id,title:'Model reply ready'});
  try{if(!standalone)workspace.collect(session,baseline,session.messages.filter(m=>m.role==='assistant'||m.role==='system').at(-1)?.text||'');}catch(e){console.error('Run review collection:',e.message);}options.onFinished?.(session);if(!skillRequest&&project.kind==='self'&&session.status==='completed'&&session.mode==='build')selfEdit.build({sessionId:session.id}).catch(e=>console.error('Interface validation:',e.message));};

 const agent=agents.find(a=>a.id===session.agent);
 if(!agent?.installed){session.status='unavailable';session.messages.push({role:'system',text:'Install '+(agent?.name||session.agent)+' on the host and refresh agents to run this session.',at:now()});finish();return;}
 if(agent.kind==='terminal'){session.status='unavailable';session.messages.push({role:'system',text:'Hermes is available in the terminal. A chat adapter is not configured.',at:now()});finish();return;}
 let context;
 const skillDraft=skillRequest&&!skillCreate?managedSkills.agentContext(prompt):null;
 try{if(standalone)fs.mkdirSync(chatFiles.generatedDirectory(session),{recursive:true});
 const uploaded=(options.files||[]).map(file=>{
  const target=chatFiles.payload(session,file);
  return (['text','markdown','html'].includes(file.format)||/\.svg$/i.test(file.name))&&file.size<=100000
   ?file.name+'\n'+fs.readFileSync(target,'utf8'):file.name+' (local file: '+target+')';
 });
 const attached=[...(options.attachments||[]).map(file=>'--- '+file.name+' ---\n'+file.text),...uploaded].join('\n');
 const artifactInstruction=standalone?'\n\nTo create a viewable file for this chat, put the finished file directly in the artifacts folder in the current working directory. Use a new filename for each output. Supported previews include HTML, Markdown, PDF, DOCX, XLSX, and common image formats.':'';
 const recall=standalone||options.headless||skillRequest?'':projectMemory.recall(project.id,session.id,prompt);
 const projectContext=standalone?'':(skillRequest?'':projectContextFiles.prompt(project.id)+projectMemory.snapshot(project.id)+recall)+workspace.refs(project.id,options.referenceIds||[])+pending.text;
 const skills=availableSkills(standalone?null:project.path,skillRequest);
 context=expandContext(standalone?null:project.path,prompt,skills,referenceFileLimit(db.settings))+projectContext+(attached?'\n\nAttached text files:\n'+attached:'')+(skillRequest?(skillDraft?.text||''):artifactInstruction)+(options.context||'')+(!skillRequest&&project.kind==='self'?'\n\nWorkbench self-edit project: edit the frontend in src/, public/, or index.html within this working copy only. Do not modify the running installation, server, credentials, dependency files or app data. Successful Build turns automatically compile a staged release for human review. Do not activate it yourself.':'');}catch(e){session.status='failed';session.messages.push({role:'system',text:e.message,at:now()});finish();return;}
 if(session.customAgent)context+='\n\nCustom agent: '+session.customAgent.name+'\n'+session.customAgent.instructions;
 context+='\n\nRespond directly to conversational messages without exploring files or running tools. Use only the tools needed for the user’s request. Follow explicitly linked sources and report access failures clearly.';
 const model=validModel(session.model)?session.model:null;
 const plan=skillRequest||session.mode==='plan';
 if(agent.kind==='pi'){
  const output={role:'assistant',text:'',at:now()};session.messages.push(output);
  session.status='running';session.updated=now();changed();
  const stream=createAgentStream(output,'pi');
  let grantSub;
  let timer,grant,failed=false;
  if(globalThis.workbenchBrowser&&!options.headless&&!skillRequest){
   const tabId=globalThis.workbenchBrowser.list().some(tab=>tab.id===session.browserTabId)?session.browserTabId:null;
   grant=agentBrowser.grant({sessionId:session.id,projectId:session.projectId,plan,tabId});
  }
  const flush=()=>{clearTimeout(timer);timer=null;broadcast('agent.output',{sessionId:session.id,messageIndex:session.messages.indexOf(output),message:output});};
  if(!skillRequest)grantSub=subagents.grant({projectId:session.projectId,agent,model,onEvent:e=>{if(stream.consume(e)&&!timer)timer=setTimeout(flush,50);}});
  const turn=startPiTurn({record:session,project,model,providers:piProviders,connections,mcp,data,plan,skillOnly:skillCreate,
   subagents,subagentGrant:grantSub,
   context:session.customAgent?.id==='seo'?Promise.resolve(context):linkedContext(prompt).then(links=>context+links).catch(()=>context),
   browserGrant:grant,browserService:agentBrowser,tabService:customTabs,onEvent:event=>{
    if(event.type==='message_end'&&event.message?.role==='assistant'&&event.message.usage){
     const usage=event.message.usage;
     output.usage??={input:0,output:0,reportedCost:0};
     for(const key of ['input','output'])if(Number.isFinite(usage[key])&&usage[key]>0)output.usage[key]+=usage[key];
     if(Number.isFinite(usage.cost?.total)&&usage.cost.total>0)output.usage.reportedCost+=usage.cost.total;
    }
    if(stream.consume(event)&&!timer)timer=setTimeout(flush,50);
   }});
  runs.set(session.id,turn);
  void turn.done.catch(error=>{if(!turn.cancelled){failed=true;stream.plain(error.message||'Pi failed.');}}).finally(()=>{
   clearTimeout(timer);grant?.close();grantSub?.close();runs.delete(session.id);
   session.status=session.cancelled||turn.cancelled?'stopped':output.text||output.events?.length?'completed':'failed';
   // A provider error is reported as a system failure even if it produced a text explanation.
   if(failed)session.status='failed';
   session.updated=now();stream.finish(session.status==='failed');
   if(session.status==='completed'){if(skillCreate)managedSkills.captureCreation(output);else if(skillDraft)managedSkills.capture(output,skillDraft.snapshot);}
   flush();finish();
  });
  return;
 }
 const effort=validEffort(session.effort);
 const reasoning=effort?['-c','model_reasoning_effort="'+effort+'"']:[];
 const remote=typeof session.remoteId==='string'&&/^[a-zA-Z0-9_-]+$/.test(session.remoteId)?session.remoteId:null;
 let args=[];
 if(agent.kind==='codex'){
  args=remote?['exec','resume','--json',...reasoning,...(plan?['-c','sandbox_mode="read-only"']:[]),...(model?['--model',model]:[]),'--skip-git-repo-check',remote,'-']:
    ['exec','--json','--skip-git-repo-check',...reasoning,...(plan?['--sandbox','read-only']:[]),...(model?['--model',model]:[]),'-'];
 }else if(agent.kind==='claude')args=['-p','--output-format','stream-json','--verbose','--include-partial-messages',...(plan?['--permission-mode','plan']:[]),...(model?['--model',model]:[]),...(remote?['--resume',remote]:[])];
 else if(agent.kind==='gemini')args=['--output-format','stream-json',...(plan?['--approval-mode','plan']:[]),...(model?['--model',model]:[]),...(remote?['--resume',remote]:[])];
 else if(agent.kind==='opencode')args=['run','--format','json',...(plan?['--agent','plan']:[]),...(model?['--model',model]:[]),...(remote?['--session',remote]:[])];
 const executable=agent.executable;
 const useCodexRpc=agent.kind==='codex'&&supportsCodexRpc(executable);
 const useOpenCodeServer=agent.kind==='opencode'&&supportsOpenCodeServer(executable);
 const openCodePassword=useOpenCodeServer?randomBytes(32).toString('base64url'):null;
 if(useCodexRpc)args=['app-server'];
 if(useOpenCodeServer)args=['serve','--hostname','127.0.0.1','--port','0'];
 let browserGrant,browserConfig,browserUrl;
 const subGrant=!skillRequest&&agentBrowserOrigin?subagents.grant({projectId:session.projectId,agent,model,
  onEvent:e=>{if(stream.consume(e)){session.updated=now();schedule();}}}):null;
 const tabGrant=!skillRequest&&!standalone&&agentBrowserOrigin?tabTransport.grant(session.projectId,plan):null;
 if(globalThis.workbenchBrowser&&agentBrowserOrigin&&!options.headless&&!skillRequest){
  try{
   const tabId=globalThis.workbenchBrowser.list().some(tab=>tab.id===session.browserTabId)?session.browserTabId:null;
   browserGrant=agentBrowser.grant({sessionId:session.id,projectId:session.projectId,plan,tabId});
   browserUrl=agentBrowserOrigin+'/api/agent-browser';
  }catch(error){browserGrant?.close();browserGrant=null;console.error('Browser setup:',error.message);}
 }
 if(browserGrant||tabGrant||subGrant){
  browserConfig=browserProviderConfig(agent.kind,browserUrl,browserGrant?.token,tabGrant?{token:tabGrant.token,url:agentBrowserOrigin+'/api/agent-tabs'}:null,
   subGrant?{token:subGrant.token,url:agentBrowserOrigin+'/api/agent-subagents'}:null);
  browserConfig.env.GOODSTUFF_BROWSER_PLAN=plan?'1':'0';
  if(agent.kind==='codex')args=[...browserConfig.args,...args];else args.push(...browserConfig.args);
  if(browserGrant)context+='\n\nThe in-app browser is available through '+JSON.stringify(browserConfig.command)+'. Run it with navigate URL, inspect, screenshot [file], click selector, or fill selector value. On PowerShell invoke the quoted command with &. Use browser actions only when requested.';
  if(tabGrant)context+='\n\nProject custom tabs are available through the goodstuff_tabs MCP server where supported, or run '+JSON.stringify(browserConfig.tabsCommand)+' with a tool name and JSON argument object. On PowerShell invoke the quoted command with &. You can pass - as the argument object and pipe JSON into the command to preserve quotes. Tools are list_tabs, read_tab, create_tab, update_tab and delete_tab. Read the revision before updating. Only modify tabs when requested.';
  if(subGrant)context+='\n\nUse the goodstuff_subagents MCP tool delegate_research when independent read-only research or review would help. Supply task and up to eight project-relative text paths. Apply changes yourself.';
 }
 const closeBrowserGrant=()=>{browserGrant?.close();tabGrant?.close();subGrant?.close();browserConfig?.close();};
 // Windows npm shims require cmd. Pass prompt via stdin except Gemini's CLI argument.
 const direct=directNodeShim(executable);
 const winShim=!direct&&process.platform==='win32'&&/\.(cmd|bat)$/i.test(executable);
 
 let child;
 try{child=spawn(direct?.executable||(winShim?'cmd.exe':executable),direct?[...direct.args,...args]:winShim?['/d','/s','/c', '""'+executable+'" '+args.map(a=>'"'+a.replaceAll('"','""')+'"').join(' ')+'"']:args,{cwd:project.path,stdio:['pipe','pipe','pipe'],windowsHide:true,windowsVerbatimArguments:winShim,env:{...process.env,...browserConfig?.env,...(useOpenCodeServer?{OPENCODE_SERVER_PASSWORD:openCodePassword}:{})}});}
 catch(e){closeBrowserGrant();session.status='failed';session.messages.push({role:'system',text:e.message,at:now()});finish();return;}
 runs.set(session.id,child);session.status='running';session.updated=now();
 const output={role:'assistant',text:'',at:now()};session.messages.push(output);changed();
 const stream=createAgentStream(output,agent.kind),decoder=new StringDecoder('utf8');
 let rpcFailure=null;
 const prepared=linkedContext(prompt).then(links=>context+links).catch(()=>context);
 let readyContext=context;
 const rpc=useCodexRpc?createCodexRpc({child,session,project,getContext:()=>readyContext,plan,model,effort,emit:e=>stream.consume(e),fail:message=>{rpcFailure=message;stream.plain(message);}}):null;
 const originalChildKill=child.kill.bind(child);
 function stopOpenCode(){
  if(!child.pid)return;
  if(process.platform==='win32'){
   const result=spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:5000,stdio:'ignore'});
   if(result.status!==0)originalChildKill();
  }else originalChildKill();
  // OpenCode streams through HTTP. Release inherited pipes even if a shim
  // leaves a descendant holding them open after shutdown.
  child.stdin.destroy();child.stdout.destroy();child.stderr.destroy();
 }
 if(useOpenCodeServer)child.kill=()=>{stopOpenCode();return true;};
 const openCode=useOpenCodeServer?createOpenCodeServer({child,session,project,context:prepared,plan,model,password:openCodePassword,emit:e=>{stream.consume(e);session.updated=now();schedule();},fail:message=>{rpcFailure=message;stream.plain(message);},stop:stopOpenCode}):null;
 if(openCode)child.replyPermission=openCode.replyPermission;
 const messageIndex=session.messages.indexOf(output);
 let buffer='',flushTimer;
 function flush(){clearTimeout(flushTimer);flushTimer=null;broadcast('agent.output',{sessionId:session.id,messageIndex,message:output});}
 function schedule(){if(!flushTimer)flushTimer=setTimeout(flush,50);}
 function line(raw){
  if(!raw.trim())return;
  try{
   const e=JSON.parse(raw);
   if(rpc){rpc.handle(e);session.updated=now();schedule();return;}
   if(e.type==='thread.started')session.remoteId=e.thread_id;
   if(e.session_id)session.remoteId=e.session_id;
   if(!stream.consume(e)&&e.type==='turn.failed')stream.plain(e.error?.message||'Agent turn failed');
  }catch{stream.plain(raw);}
  if(options.headless&&output.text.length>120000)output.text=output.text.slice(0,120000);session.updated=now();schedule();
 }
 if(!openCode)child.stdout.on('data',b=>{buffer+=decoder.write(b);let i;while((i=buffer.indexOf('\n'))>=0){line(buffer.slice(0,i));buffer=buffer.slice(i+1);}});
 child.stderr.on('data',b=>broadcast('runLog',{sessionId:session.id,text:b.toString()}));
 child.on('error',e=>{output.text+='\n'+e.message;});
 child.on('close',code=>{closeBrowserGrant();buffer+=decoder.end();if(buffer)line(buffer);clearTimeout(flushTimer);runs.delete(session.id);session.status=session.cancelled?'stopped':!rpcFailure&&(openCode?openCode.finished:code===0)&&(!rpc||rpc.finished)?'completed':'failed';session.updated=now();stream.finish(session.status==='failed');if(session.status==='completed'){if(skillCreate)managedSkills.captureCreation(output);else if(skillDraft)managedSkills.capture(output,skillDraft.snapshot);}if(!output.text&&!output.skillChange)output.text=session.status==='stopped'?'Agent stopped.':'Agent exited with code '+code+'.';finish();});
 child.stdin.on('error',()=>{});
 if(!openCode)void prepared.then(value=>{readyContext=value;if(child.killed||child.exitCode!==null||session.cancelled)return;if(rpc)rpc.start();else child.stdin.end(value);});
}
function createSession(body){
 pruneStandaloneChats();
 const p=body.projectId?activeProject(body.projectId):null;if(p?.kind==='self')selfEdit.requireIdle();const prompt=String(body.prompt||'').trim();if(!prompt)throw Error('Enter a prompt');
 const savedLibrary=libraryAttachments(body.libraryIds);
 const refs=body.referenceIds||[],attachments=chatAttachments(body.attachments);
 if(p)workspace.refs(p.id,refs);else if(refs.length)throw Error('Project references require a project');
 const custom=body.customAgentId?customAgents.get(body.customAgentId):null;
 const session={id:id(),projectId:p?.id??null,agent:custom?'pi':body.agent||'pi',model:custom?custom.model||null:validModel(body.model)?body.model:null,effort:validEffort(body.effort),mode:body.mode==='plan'?'plan':'build',title:String(body.title||prompt.split('\n')[0]).slice(0,72),status:'queued',created:now(),updated:now(),referenceIds:body.referenceIds||[],messages:[{role:'user',text:prompt,referenceIds:refs,at:now(),...(attachments.length?{attachments}:{})}],...(custom?{customAgent:{id:custom.id,name:custom.name,instructions:custom.instructions}}:{})};
 const files=[...chatFiles.saveUploads(session,body.uploads,now()),...chatFiles.saveLibraryFiles(session,savedLibrary,now())];
 if(files.length)session.messages[0].files=files;
 db.sessions.unshift(session);runSession(session,prompt,{referenceIds:refs,attachments,files});return session;
}
function nextRun(schedule,from=new Date()){
 const n=new Date(from);
 if(schedule.frequency==='hourly')n.setHours(n.getHours()+1);
 else if(schedule.frequency==='weekly')n.setDate(n.getDate()+7);
 else if(schedule.frequency==='daily')n.setDate(n.getDate()+1);
 else return null;
 return n.toISOString();
}
let backgroundAccess=()=>false;
const triggers=createTriggers({db,findProject,safeFile,workspace,connections,changed,broadcast,run:runSession,agents:()=>agents,skillsFor:root=>availableSkills(root,false),canRun:()=>backgroundAccess()});
let scheduleTimer;
function runSchedules(){
 if(!backgroundAccess())return;
 for(const s of db.schedules){
  if(!s.enabled||!s.nextRun||Date.parse(s.nextRun)>Date.now()||findProject(s.projectId).archivedAt)continue;
  try{triggers.schedule(s);s.lastRun=now();}catch(e){s.error=e.message;}
  s.nextRun=nextRun(s);if(!s.nextRun)s.enabled=false;changed();
 }
}

function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));}
async function body(req,limit=4_000_000){let s='';for await(const chunk of req){s+=chunk;if(s.length>limit)throw Error('Request too large');}return s?JSON.parse(s):{};}
const remoteToken=process.env.WORKBENCH_TOKEN;
const listenHost=process.env.WORKBENCH_HOST||'127.0.0.1';
if(!['127.0.0.1','localhost','::1'].includes(listenHost)&&(!remoteToken||remoteToken.length<32))throw Error('Remote binding requires a WORKBENCH_TOKEN of at least 32 characters. Use HTTPS via a private proxy.');
const webSessions=new Map();
function directLoopback(req,requireOrigin=false){
 if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return false;
 try{
  const address=new URL('http://'+req.headers.host);
  if(!['127.0.0.1','localhost','[::1]'].includes(address.hostname))return false;
  if(req.headers.origin)return req.headers.origin===address.origin;
  return !requireOrigin&&!['same-site','cross-site'].includes(req.headers['sec-fetch-site']);
 }catch{return false;}
}
function authorized(req){
 const host=String(req.headers.host||'').split(':')[0];
 const origin=req.headers.origin;
 // Local development and packaged app use loopback. Reject cross-origin browser requests.
 let originHost;
 try{originHost=origin?new URL(origin).hostname:null;}catch{return false;}
 if(directLoopback(req))return true;
 if(originHost&&['127.0.0.1','localhost','[::1]'].includes(originHost))return false;
 const deviceCookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('wb_device='))?.slice(10);
 if(deviceCookie&&mobilePairing.identity(deviceCookie)&&(!originHost||originHost===host))return true;
 const cookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('wb_session='))?.slice(11);
 if(cookie&&webSessions.get(cookie)>Date.now()&&(!originHost||originHost===host))return true;
 const supplied=String(req.headers.authorization||'').replace(/^Bearer /,'')||'';
 return !!remoteToken&&supplied.length===remoteToken.length&&Buffer.byteLength(supplied)===Buffer.byteLength(remoteToken)&&timingSafeEqual(Buffer.from(supplied),Buffer.from(remoteToken))&&(!originHost||originHost===host);
}
export function startServer(port=Number(process.env.WORKBENCH_PORT||4317),{workAuth=createWorkAuth()}={}){
 backgroundAccess=()=>workAuth.active();
 function stopLockedWork(){
  if(workAuth.active())return;
  void mcp.close();
  for(const run of runs.values())try{run.kill();}catch{}
  for(const terminal of terminals.values())try{terminal.proc.kill();}catch{}
 }
 const workCookie=req=>String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('wb_work='));
 function closeWorkSockets(req){
  const cookie=workCookie(req);if(!cookie)return;
  for(const ws of clients)if(ws.workCookie===cookie)ws.close(1008,'Account access revoked');
 }
 async function verifiedRequest(req){
  const device=String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('wb_device='))?.slice(10);
  if(device&&!mobilePairing.identity(device)){closeWorkSockets(req);return false;}
  const ok=await workAuth.verify(req);
  if(!ok){closeWorkSockets(req);stopLockedWork();}
  return ok;
 }
 pruneStandaloneChats();
 const previews=createProjectPreviews({findProject,safeFile});
 const chatCleanup=setInterval(pruneStandaloneChats,60*60*1000);chatCleanup.unref();
 const server=http.createServer(async(req,res)=>{
  const requestUrl=new URL(req.url,'http://localhost');
  if(requestUrl.pathname==='/api/work-auth/session'&&req.method==='POST'){
   try{
    if(!workAuth.sameOrigin(req)||!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,403,{error:'Access denied'});
    const input=await body(req,10000);await workAuth.establish(req,res,input.token);return json(res,200,{ok:true});
   }catch{return json(res,403,{error:'Account verification failed'});}
  }
  if(requestUrl.pathname==='/api/work-auth/logout'&&req.method==='POST'){
   if(!workAuth.sameOrigin(req))return json(res,403,{error:'Access denied'});
   workAuth.close(req,res);closeWorkSockets(req);stopLockedWork();return json(res,200,{ok:true});
  }
  if(requestUrl.pathname.startsWith('/api/artifact-assets/')&&artifactPreviews.serve(req,res,requestUrl))return;
  if(requestUrl.pathname==='/api/agent-subagents'){
   const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
   if(!directLoopback(req)||req.headers.origin||req.headers.forwarded||req.headers['x-forwarded-for']||!subagents.has(token))return json(res,403,{error:'Subagent access denied'});
   if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'});return res.end();}
   try{const result=await subagents.rpc(token,await body(req,64000));if(!result){res.writeHead(202);return res.end();}return json(res,200,result);}
   catch(error){return json(res,400,{error:error.message});}
  }
  if(requestUrl.pathname==='/api/agent-tabs'){
   const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
   if(!directLoopback(req)||req.headers.origin||req.headers.forwarded||req.headers['x-forwarded-for']||!tabTransport.has(token))return json(res,403,{error:'Tab access denied'});
   if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'});return res.end();}
   try{const result=tabTransport.handle(token,await body(req,256000));if(result===null){res.writeHead(202);return res.end();}return json(res,200,result);}
   catch(error){return json(res,400,{error:error.message});}
  }
  if(requestUrl.pathname==='/api/agent-browser'){
   const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
   if(!directLoopback(req)||req.headers.origin||req.headers.forwarded||req.headers['x-forwarded-for']||!agentBrowser.has(token))return json(res,403,{error:'Browser access denied'});
   if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'});return res.end();}
   try{
    const result=await agentBrowser.handle(token,await body(req,64000));
    if(result===null){res.writeHead(202);return res.end();}
    return json(res,200,result);
   }catch(error){return json(res,400,{error:error.message});}
  }
  if(requestUrl.pathname==='/api/login'&&req.method==='POST'){
   try{
    const origin=req.headers.origin,host=String(req.headers.host||'').split(':')[0];
    if(origin&&new URL(origin).hostname!==host)return json(res,403,{error:'Access denied'});
    const b=await body(req),supplied=String(b.token||'');
    if(!remoteToken||remoteToken.length<32||supplied.length!==remoteToken.length||Buffer.byteLength(supplied)!==Buffer.byteLength(remoteToken)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(remoteToken)))return json(res,403,{error:'Invalid access token'});
    const cookie=randomBytes(32).toString('base64url');webSessions.set(cookie,Date.now()+86400000);
    res.setHeader('Set-Cookie','wb_session='+cookie+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400'+(req.headers['x-forwarded-proto']==='https'?'; Secure':''));
    return json(res,200,{ok:true});
   }catch{return json(res,400,{error:'Invalid login'});}
  }
  if(requestUrl.pathname==='/api/mobile/pair/start'&&req.method==='POST'){
   if(!directLoopback(req,true)||!await workAuth.verify(req))return json(res,403,{error:'Pair phones from the signed-in desktop app.'});
   return json(res,200,mobilePairing.start());
  }
  if(requestUrl.pathname==='/api/mobile/pair/claim'&&req.method==='POST'){
   try{
    const origin=req.headers.origin,host=String(req.headers.host||'').split(':')[0];
    if(origin&&new URL(origin).hostname!==host)return json(res,403,{error:'Access denied'});
    const input=await body(req,1000),result=mobilePairing.claim(input.code,input.name);
    res.setHeader('Set-Cookie','wb_device='+result.cookie+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=31536000');
    return json(res,200,result.device);
   }catch(error){return json(res,400,{error:error.message});}
  }
  if(requestUrl.pathname.startsWith('/api/hooks/')&&req.method==='POST'){
   if(!workAuth.active())return json(res,403,{error:'An approved online account is required.'});
   try{const token=String(req.headers.authorization||'').replace(/^Bearer /,'')||String(req.headers['x-workbench-webhook-token']||'');const payload=await body(req,64000);const result=triggers.webhook(requestUrl.pathname.split('/').at(-1),token,payload,req.headers['idempotency-key']);return json(res,202,{jobId:result.job?.id,duplicate:result.duplicate});}
   catch(e){return json(res,/token|disabled|not found/i.test(e.message)?403:400,{error:e.message});}
  }
  if(requestUrl.pathname.startsWith('/api/')&&!requestUrl.pathname.startsWith('/api/oauth/callback/')&&!await verifiedRequest(req))return json(res,403,{error:'An approved online account is required.'});
  if(!requestUrl.pathname.startsWith('/api/')&&!fs.existsSync(path.join(root,'dist','index.html')))return json(res,403,{error:'Access denied'});
  const url=new URL(req.url,'http://localhost');const route=url.pathname;
  if(route.startsWith('/api/oauth/callback/')&&req.method==='GET'){
   const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
   try{await connections.callback(route.split('/').at(-1),url);res.writeHead(200,{...headers,'Content-Type':'text/html'});res.end('<h2>Connection completed</h2><p><a href="/">Return to Workbench</a></p>');}
   catch{res.writeHead(400,{...headers,'Content-Type':'text/html'});res.end('<h2>Sign-in did not complete</h2><p><a href="/">Return to Workbench</a> for details.</p>');}return;
  }
  if(!route.startsWith('/api/')){
   if(route==='/standalone'){res.writeHead(308,{Location:'/standalone/'});return res.end();}
   const standalone=route.startsWith('/standalone/');
   const bundled=path.join(root,'dist');
   const dist=standalone?path.join(bundled,'standalone'):selfEdit.activeDist();
   const relative=standalone?route.slice('/standalone'.length):route;
   let f=path.resolve(dist,'.'+decodeURIComponent(relative));
   if(!f.startsWith(dist+path.sep)&&f!==dist)return json(res,403,{error:'Invalid path'});
   if(standalone){
    if(f===dist)f=path.join(dist,'index.html');
    if(!fs.existsSync(f)||!fs.statSync(f).isFile())return json(res,404,{error:'Standalone asset not found. Run npm run build.'});
   }
   if(!fs.existsSync(f)&&route.startsWith('/assets/')){const fallback=path.resolve(root,'dist','.'+decodeURIComponent(route));if(fallback.startsWith(path.join(root,'dist','assets')+path.sep)&&fs.existsSync(fallback))f=fallback;else return json(res,404,{error:'Asset not found'});}
   if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(dist,'index.html');
   if(!fs.existsSync(f))return json(res,404,{error:'Run npm run dev or npm run build first'});
   const ext=path.extname(f);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json','.ttf':'font/ttf','.woff2':'font/woff2'})[ext]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':ext==='.html'?'no-store':'no-cache',...(ext==='.html'?{'X-Frame-Options':route==='/documentation/technical-reference.html'?'SAMEORIGIN':'DENY'}:{})});fs.createReadStream(f).pipe(res);return;
  }
  try{
   if(route.startsWith('/api/profile-backup/')){
    const deviceCookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('wb_device='))?.slice(10);
    if(!directLoopback(req,req.method!=='GET')&&!(deviceCookie&&mobilePairing.identity(deviceCookie)))return json(res,403,{error:'Trusted desktop or paired phone required'});
    const idle=()=>{if(runs.size||terminals.size||db.councils?.some(c=>c.status==='running')||research.listAll().some(r=>r.status==='running'))throw Error('Finish active sessions, terminals and research before backing up or restoring.');};
    if(route==='/api/profile-backup/status'&&req.method==='GET')return json(res,200,{recovery:profileBackup.recoveryAvailable(),pending:fs.existsSync(data+'.profile-pending')});
    if(route.startsWith('/api/profile-backup/download/')&&req.method==='GET'){
     const result=profileBackup.takeDownload(route.split('/').at(-1));
     try{
      res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Disposition':'attachment; filename="Workbench-profile.wbp"'});
      await pipelineBackup(fs.createReadStream(result.file),res);
     }finally{result.cleanup();}
     return;
    }
    if(route==='/api/profile-backup/preview'&&req.method==='POST'){
     const dir=profileBackup.temporary(),upload=path.join(dir,'upload');
     try{
      const password=decodeURIComponent(String(req.headers['x-backup-password']||''));
      const output=fs.openSync(upload,'wx',0o600);let size=0;
      try{for await(const chunk of req){size+=chunk.length;if(size>8*1024**3+100000000)throw Error('Backup exceeds size limit');fs.writeSync(output,chunk);}}finally{fs.closeSync(output);}
      return json(res,200,await profileBackup.preview(upload,password));
     }finally{fs.rmSync(dir,{recursive:true,force:true});}
    }
    const input=await body(req,3000000);
    if(route==='/api/profile-backup/export'&&req.method==='POST'){
     idle();save();
     const result=await profileBackup.exportFile(input.password,input.preferences||{},db.projects);
     return json(res,200,{token:profileBackup.registerDownload(result),skipped:result.stats.skipped});
    }
    if(route==='/api/profile-backup/commit'&&req.method==='POST'){
     idle();
     const file=path.join(data,'profile-recovery-preferences.json');
     fs.writeFileSync(file+'.tmp',JSON.stringify(input.preferences||{}),{mode:0o600});fs.renameSync(file+'.tmp',file);
     return json(res,200,profileBackup.commit(input.token));
    }
    if(route==='/api/profile-backup/recover'&&req.method==='POST'){
     idle();
     const preferenceFile=path.join(data+'.profile-recovery','profile-recovery-preferences.json');
     const preferences=fs.existsSync(preferenceFile)?JSON.parse(fs.readFileSync(preferenceFile,'utf8')):null;
     return json(res,200,{...profileBackup.stageRecovery(),preferences});
    }
    return json(res,404,{error:'Backup route not found'});
   }
   if(req.method!=='GET'&&fs.existsSync(data+'.profile-pending'))return json(res,409,{error:'Restart Workbench to complete the pending profile restore.'});
   const b=req.method==='GET'?{}:await body(req,route.startsWith('/api/library')?12_000_000:4_000_000);
   if(route.startsWith('/api/mcp/')){
    if(!directLoopback(req,req.method!=='GET')||req.headers.forwarded||req.headers['x-forwarded-for']||req.headers['x-forwarded-host']||req.headers['x-forwarded-proto'])
     return json(res,403,{error:'Manage MCP servers from the trusted desktop host.'});
    if(route==='/api/mcp/status'&&req.method==='GET')return json(res,200,mcp.status());
    if(req.method==='POST'){
     if(route==='/api/mcp/initialize'){await mcp.initialize();return json(res,200,mcp.status());}
     if(route==='/api/mcp/reload'){await mcp.reload();return json(res,200,mcp.status());}
     if(route==='/api/mcp/connect'){await mcp.connect(b.server,true);return json(res,200,mcp.status());}
     if(route==='/api/mcp/disconnect'){await mcp.disconnect(b.server);return json(res,200,mcp.status());}
     if(route==='/api/mcp/tool'){mcp.selectTool(b.server,b.name,b.enabled,b.readOnly);return json(res,200,mcp.status());}
     if(route==='/api/mcp/resource')return json(res,200,{text:await mcp.readResource(b.server,b.id)});
     if(route==='/api/mcp/prompt')return json(res,200,{text:await mcp.getPrompt(b.server,b.name,b.arguments)});
    }
    return json(res,404,{error:'MCP route not found.'});
   }
   if(route.startsWith('/api/solo-dev')){
    const deviceCookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('wb_device='))?.slice(10);
    if(!directLoopback(req,req.method!=='GET')&&!(deviceCookie&&mobilePairing.identity(deviceCookie)))return json(res,403,{error:'A trusted desktop or paired phone is required'});
    const state=soloDev.read();
    if(route==='/api/solo-dev/status'&&req.method==='GET')return json(res,200,{enabled:state.enabled,revision:state.revision});
    if(route==='/api/solo-dev'&&req.method==='GET')return state.enabled?json(res,200,state):json(res,403,{error:'Solo Dev Channel is off'});
    if(route==='/api/solo-dev/logo'&&req.method==='GET'){
     if(!state.enabled)return json(res,403,{error:'Solo Dev Channel is off'});
     const bytes=soloDev.logoBytes(url.searchParams.get('id')||state.company.logoId);
     if(!bytes)return json(res,404,{error:'Logo not found'});
     res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(bytes);
    }
    if(route==='/api/solo-dev/invoice.pdf'&&req.method==='GET'){
     if(!state.enabled)return json(res,403,{error:'Solo Dev Channel is off'});
     const invoice=state.invoices.find(i=>i.id===url.searchParams.get('id'));
     if(!invoice)return json(res,400,{error:'Invoice not found'});
     const document=invoice.status==='draft'?{...invoice,number:'DRAFT',seller:state.company,client:state.clients.find(c=>c.id===invoice.clientId)||{}}:invoice;
     const bytes=invoicePdf(document,document.seller.logoId?soloDev.logoBytes(document.seller.logoId):null);
     res.writeHead(200,{'Content-Type':'application/pdf','Content-Length':bytes.length,'Cache-Control':'no-store','Content-Disposition':'attachment; filename="'+document.number+'.pdf"','X-Content-Type-Options':'nosniff'});
     return res.end(bytes);
    }
    if(route==='/api/solo-dev'&&req.method==='POST'){
     if(b.action==='company'&&b.logoData){
      if(!state.enabled)return json(res,403,{error:'Solo Dev Channel is off'});
      if(b.revision!==state.revision)return json(res,409,{error:'This record changed. Refresh and retry your edit.'});
      b.logoId=await soloDev.storeLogo(b.logoData);delete b.logoData;
     }
     if(b.action==='repos'&&b.projectId&&!db.projects.some(p=>p.id===b.projectId&&!p.archivedAt))throw Error('Project is unavailable');
     const updated=soloDev.mutate(b.action,b);
     broadcast('solo-dev.changed',{enabled:updated.enabled,revision:updated.revision});
     return json(res,200,updated);
    }
    return json(res,404,{error:'Not found'});
   }
   if(route==='/api/file-browser/open'&&req.method==='POST')return json(res,200,artifactPreviews.grantFile(b));
   if(route==='/api/artifact-preview'&&req.method==='POST')return json(res,200,artifactPreviews.grant(b));
   if(route==='/api/artifact-preview/close'&&req.method==='POST'){artifactPreviews.close(b.token);return json(res,200,{ok:true});}
   if(route==='/api/styled-export'&&req.method==='GET'){
    const kind=url.searchParams.get('kind'),id=url.searchParams.get('id');
    let item;
    if(kind==='library')item=library.get(id);
    else{
     const source=librarySources(kind).find(s=>s.id===id);if(!source)throw Error('Source is unavailable');
     item={title:source.title,content:kind==='reports'?research.get(id).report:council.get(id).conclusion};
    }
    if(typeof item.content!=='string')throw Error('No text content to export');
    const result=styledExport(item,url.searchParams.get('format'));
    res.writeHead(200,{'Content-Type':result.mime,'Content-Length':result.bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
     'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(result.name)});
    return res.end(result.bytes);
   }
   if(route==='/api/custom-agents'&&req.method==='GET')return json(res,200,customAgents.list());
   if(route==='/api/custom-agents'&&req.method==='POST')return json(res,201,customAgents.upsert(b));
   if(route==='/api/custom-agents'&&req.method==='PUT')return json(res,200,customAgents.upsert(b,b.id));
   if(route==='/api/custom-agents'&&req.method==='DELETE')return json(res,200,customAgents.remove(b.id));
   if(route==='/api/custom-agents/draft'&&req.method==='POST'){
    const request=String(b.request||'').trim();if(!request||request.length>10000)throw Error('Describe the agent in up to 10,000 characters');
    const model=b.model||piProviders.models()[0]?.id;if(!validModel(model))throw Error('Configure a Pi provider and select a model first');
    const record={id:id(),effort:'medium'};
    const output={role:'assistant',text:''},stream=createAgentStream(output,'pi');
    const turn=startPiTurn({record,project:{path:root},model,providers:piProviders,data,skillOnly:true,
     context:Promise.resolve('Create a custom agent configuration from the user request. Return only JSON with string fields name, description, instructions. Write complete actionable instructions including scope and honest tool limitations. User request:\n'+request),
     onEvent:event=>stream.consume(event)});
    const timer=setTimeout(()=>turn.kill(),120000);timer.unref();
    try{
     await turn.done;
     if(turn.cancelled)throw Error('Agent creation timed out');
     const raw=output.text.trim().replace(/^```(?:json)?\s*|\s*```$/g,'');
     let draft;try{draft=JSON.parse(raw);}catch{throw Error('The model did not return a valid agent configuration. Try again.');}
     if(typeof draft.name!=='string'||typeof draft.instructions!=='string')throw Error('The model returned an incomplete configuration');
     return json(res,200,{name:draft.name.slice(0,100),description:String(draft.description||'').slice(0,300),instructions:draft.instructions.slice(0,50000),model});
    }finally{clearTimeout(timer);fs.rmSync(path.join(data,'pi-sessions',record.id),{recursive:true,force:true});}
   }
   if(route==='/api/library'&&req.method==='GET')return json(res,200,library.list(url.searchParams.get('kind')||undefined));
   if(route==='/api/library'&&req.method==='POST'){
    const {kind,title,description,tags,content,file}=b;
    return json(res,201,library.save({kind,title,description,tags,content,file}));
   }
   if(route==='/api/library'&&req.method==='PUT'){
    const {title,description,tags,content,file}=b;
    return json(res,200,library.save({title,description,tags,content,file},b.id));
   }
   if(route==='/api/library'&&req.method==='DELETE')return json(res,200,library.remove(b.id));
   if(route==='/api/library/item'&&req.method==='GET')return json(res,200,library.get(url.searchParams.get('id')));
   if(route==='/api/library/sources'&&req.method==='GET')return json(res,200,librarySources(url.searchParams.get('kind')));
   if(route==='/api/library/import'&&req.method==='POST')return json(res,201,saveLibrarySource(b.kind,b.id));
   if(route==='/api/library/file'&&req.method==='GET'){
    const {metadata,bytes}=library.file(url.searchParams.get('id'));
    const name=encodeURIComponent(metadata.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
    const inline=metadata.mime.startsWith('image/')&&!url.searchParams.has('download');
    res.writeHead(200,{'Content-Type':metadata.mime,'Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
     'Content-Security-Policy':"default-src 'none'; sandbox",'Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+name});
    return res.end(bytes);
   }
   if(route==='/api/library/export'&&req.method==='GET'){
    const item=library.get(url.searchParams.get('id'));if(item.kind!=='reports')throw Error('Choose a saved report');
    const bytes=researchBundle({id:item.id,report:item.content,mode:item.source?.mode,template:{format:item.source?.format}});
    res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="report-'+item.id+'.zip"','Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end(bytes);
   }
   if(route==='/api/research/config'&&req.method==='GET')return json(res,200,{...researchSearch.status(),models:piProviders.models(),agents:researchAgents});
   if(route==='/api/research/config'&&req.method==='POST'){
    if(!directLoopback(req,true)||req.headers.forwarded||req.headers['x-forwarded-for'])return json(res,403,{error:'Configure search from the desktop app.'});
    return json(res,200,b.provider?researchSearch.select(b.provider):researchSearch.configure(b.apiKey));
   }
   if(route==='/api/research/templates'&&req.method==='GET')return json(res,200,research.templateList());
   if(route==='/api/research/templates'&&req.method==='POST')return json(res,201,research.putTemplate(b));
   if(route==='/api/research'&&req.method==='GET'){
    const projectId=url.searchParams.get('project');
    return json(res,200,projectId?research.list(projectId):url.searchParams.get('scope')==='global'?research.listAll().filter(r=>!r.projectId):research.listAll());
   }
   if(route==='/api/research'&&req.method==='POST')return json(res,201,research.start(b));
   if(route==='/api/research/export'&&req.method==='GET'){
    const run=research.get(url.searchParams.get('id'));if(run.projectId)activeProject(run.projectId);
    const bytes=researchBundle(run);
    res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="research-'+run.id+'.zip"','Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end(bytes);
   }
   if(['/api/research/run','/api/research/stop','/api/research/resume'].includes(route)){
    const run=research.get(req.method==='GET'?url.searchParams.get('id'):b.id);if(run.projectId)activeProject(run.projectId);
    if(route==='/api/research/run'&&req.method==='GET')return json(res,200,run);
    if(route==='/api/research/run'&&req.method==='DELETE'){research.remove(run.id);return json(res,200,{ok:true});}
    if(route==='/api/research/stop'&&req.method==='POST')return json(res,200,research.stop(run.id));
    if(route==='/api/research/resume'&&req.method==='POST')return json(res,200,research.resume(run.id,b.searchProvider));
   }
   if(route==='/api/council/models'&&req.method==='GET')return json(res,200,{models:piProviders.models()});
   if(route==='/api/council'&&req.method==='GET')return json(res,200,council.list(url.searchParams.get('project')));
   if(route==='/api/council/discussion'&&req.method==='GET')return json(res,200,council.get(url.searchParams.get('id')));
   if(route==='/api/council'&&req.method==='POST')return json(res,201,council.start(b));
   if(route==='/api/council/stop'&&req.method==='POST')return json(res,200,council.stop(b.id));
   if(route==='/api/council'&&req.method==='DELETE')return json(res,200,council.remove(b.id));
   if(route==='/api/mobile/devices'&&req.method==='GET'){
    if(!directLoopback(req))return json(res,403,{error:'Manage paired phones from the desktop app.'});
    return json(res,200,{devices:mobilePairing.list()});
   }
   if(route==='/api/mobile/revoke'&&req.method==='POST'){
    if(!directLoopback(req,true))return json(res,403,{error:'Manage paired phones from the desktop app.'});
    mobilePairing.revoke(b.id);
    for(const ws of clients)if(ws.mobileDeviceId===b.id)ws.terminate();
    return json(res,200,{ok:true});
   }
   if(route==='/api/projects/folders'&&req.method==='GET'){
    if(!directLoopback(req)||req.headers.forwarded||req.headers['x-forwarded-for']||req.headers['x-forwarded-host']||req.headers['x-forwarded-proto'])return json(res,403,{error:'Browse folders on the computer running Goodstuff-Work.'});
    return json(res,200,browseFolders(url.searchParams.get('path')||''));
   }
   if(route==='/api/projects/repository'&&req.method==='PATCH'){
    const project=findProject(b.id);
    const repository=b.repository?githubRepository(b.repository):null;
    if(b.updateOrigin){if(!repository)throw Error('Enter a repository to update the Git origin');await updateGitOrigin(project.path,repository);}
    project.githubPublishRepo=repository;
    if(repository&&!project.githubRepositories?.some(item=>item.toLowerCase()===repository.toLowerCase()))project.githubRepositories=[...(project.githubRepositories||[]),repository];
    changed();return json(res,200,project);
   }
   if(route==='/api/project-preview'&&['GET','POST'].includes(req.method)){
    if(!directLoopback(req,req.method==='POST')||req.headers.forwarded||req.headers['x-forwarded-for']||req.headers['x-forwarded-host']||req.headers['x-forwarded-proto'])return json(res,403,{error:'Open project previews on the computer running Goodstuff-Work.'});
    if(req.method==='GET')return json(res,200,previews.status(url.searchParams.get('project')));
    if(b.action==='start')return json(res,200,await previews.start(b.projectId));
    if(b.action==='stop')return json(res,200,previews.stop(b.projectId));
    if(b.action==='open')return json(res,200,await previews.open(b.projectId,typeof b.path==='string'?b.path:''));
    throw Error('Unknown project preview action');
   }
   if(route==='/api/projects/inspect'&&req.method==='POST')return json(res,200,inspectProjectFolder(b.path));
   if(route==='/api/support/status'&&req.method==='GET'){
    return json(res,200,{version:JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version,
     platform:process.platform,architecture:process.arch,uptimeSeconds:Math.round(process.uptime()),
     memoryMB:Math.round(process.memoryUsage().rss/1048576),runningTasks:runs.size,
     pairedPhones:mobilePairing.list().length,
     agents:agents.map(({id,name,installed})=>({id,name,installed}))});
   }
   if(route==='/api/state'&&req.method==='GET')return json(res,200,{...clientState(),agents,connections:connections.list(),version:JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version});
   if(route==='/api/settings/reference-files'&&req.method==='GET')return json(res,200,{limitMB:referenceFileLimit(db.settings),maxMB:maxReferenceFileMB});
   if(route==='/api/settings/reference-files'&&req.method==='POST'){
    if(!validReferenceFileMB(b.limitMB))throw Error('Choose a whole number from 1 to '+maxReferenceFileMB+' MB.');
    const previous=db.settings;
    db.settings={...previous,referenceFileMB:b.limitMB};
    try{changed();}catch(error){db.settings=previous;throw error;}
    return json(res,200,{limitMB:b.limitMB,maxMB:maxReferenceFileMB});
   }
   if(route==='/api/custom-tabs'&&req.method==='POST'){
    activeProject(b.projectId);
    const input=await generateCustomTab(b,piProviders,data);
    return json(res,201,customTabs.create(b.projectId,input));
   }
   if(route==='/api/custom-tabs'&&req.method==='GET')return json(res,200,customTabs.list(url.searchParams.get('project')));
   if(route==='/api/custom-tabs'&&req.method==='PATCH')return json(res,200,customTabs.update(b.projectId,b.id,b));
   if(route==='/api/custom-tabs'&&req.method==='DELETE')return json(res,200,customTabs.remove(b.projectId,b.id,b.revision));
   if(route==='/api/projects/overview'&&req.method==='GET'){
    const project=findProject(url.searchParams.get('project'));
    const overview=await projectOverview(project,safeFile);
    return json(res,200,{...overview,context:projectContextFiles.saved(project.id),memory:projectMemory.get(project.id)});
   }
   if(route==='/api/projects/logo'&&req.method==='GET'){
    const project=findProject(url.searchParams.get('id'));
    if(project.appearance?.type!=='image')throw Error('Project image not found');
    const file=path.join(logosDir,project.id);
    if(!fs.existsSync(file))throw Error('Project image not found');
    res.writeHead(200,{'Content-Type':project.appearance.mime,'Content-Length':fs.statSync(file).size,'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});
    return fs.createReadStream(file).pipe(res);
   }
   if(route==='/api/projects/memory'&&req.method==='POST'){
    return json(res,200,projectMemory.update(b.projectId,b.action,b));
   }
   if(route==='/api/projects/context'&&req.method==='POST'){
    if(b.action==='rules')return json(res,200,projectContextFiles.setRules(b.projectId,b.rules,b.base));
    if(b.action==='link')return json(res,200,projectContextFiles.addFile(b.projectId,b.path));
    if(b.action==='upload')return json(res,201,projectContextFiles.upload(b.projectId,b.files));
    if(b.action==='remove')return json(res,200,projectContextFiles.remove(b.projectId,b.fileId));
    throw Error('Unknown project context action');
   }
   if(route==='/api/projects/context/file'&&req.method==='GET'){
    const {file,target}=projectContextFiles.download(url.searchParams.get('project'),url.searchParams.get('file'));
    const name=encodeURIComponent(file.name).replace(/['()*]/g,character=>'%'+character.charCodeAt(0).toString(16));
    res.writeHead(200,{'Content-Disposition':`attachment; filename*=UTF-8''${name}`,'Content-Type':'application/octet-stream','Content-Length':fs.statSync(target).size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return fs.createReadStream(target).pipe(res);
   }
   if(route==='/api/skills'){
    if(req.method==='GET')return json(res,200,managedSkills.all());
    if(req.method==='POST')return json(res,201,managedSkills.commit('create',b));
    if(req.method==='PATCH')return json(res,200,managedSkills.commit('update',b,b));
    if(req.method==='DELETE'){managedSkills.commit('delete',null,b);return json(res,200,{ok:true});}
   }
   if(route==='/api/skills/proposal'&&req.method==='POST'){
    const session=db.sessions.find(item=>item.id===b.sessionId);
    const proposal=session?.messages.find(item=>item.role==='assistant'&&item.skillChange?.id===b.proposalId)?.skillChange;
    if(!proposal||proposal.status!=='pending')throw Error('This skill proposal has already been resolved or is unavailable.');
    if(b.action==='apply')managedSkills.commit(proposal.operation,proposal.skill,{id:proposal.targetId,revision:proposal.revision},proposal);
    else if(b.action==='discard'){
     proposal.status='discarded';
     try{changed();}catch(error){proposal.status='pending';throw error;}
    }else throw Error('Unknown skill proposal action');
    return json(res,200,{ok:true});
   }
   if(route==='/api/self/status'&&req.method==='GET')return json(res,200,selfEdit.status());
   if(route==='/api/self/diff'&&req.method==='GET')return json(res,200,selfEdit.diff(url.searchParams.get('id'),url.searchParams.get('path')));
   if(route==='/api/self/enable'&&req.method==='POST')return json(res,201,selfEdit.enable());
   if(route==='/api/self/source'&&req.method==='POST')return json(res,200,selfEdit.configureSource(b.path));
   if(route==='/api/self/build'&&req.method==='POST')return json(res,200,await selfEdit.build());
   if(route==='/api/self/apply'&&req.method==='POST')return json(res,200,selfEdit.apply(b.id));
   if(route==='/api/self/reject'&&req.method==='POST')return json(res,200,selfEdit.reject(b.id));
   if(route==='/api/self/rollback'&&req.method==='POST')return json(res,200,selfEdit.rollback({bundled:b.bundled===true}));
   if(route==='/api/browser'&&req.method==='POST'){
    const browser=globalThis.workbenchBrowser;if(!browser)throw Error('Desktop browser is unavailable');
    if(b.action==='list')return json(res,200,browser.list());
    if(b.action==='navigate')return json(res,200,await browser.navigate(String(b.id),String(b.url)));
    if(b.action==='inspect')return json(res,200,await browser.inspect(String(b.id)));
    if(b.action==='click'||b.action==='fill')return json(res,200,await browser.interact(String(b.id),b.action,b.selector,b.value));
    throw Error('Unknown browser action');
   }
   if(route==='/api/connections'&&req.method==='GET')return json(res,200,connections.list());
   if(route==='/api/connections/configure'&&req.method==='POST'){connections.configure(b.id,b);return json(res,200,{ok:true});}
   if(route==='/api/connections/token'&&req.method==='POST')return json(res,200,await connections.connectToken(b.id,b.token));
   if(route==='/api/connections/connect'&&req.method==='POST'){
    const local=directLoopback(req)&&!req.headers.forwarded&&!req.headers['x-forwarded-for'];
    if(!local&&!String(process.env.WORKBENCH_OAUTH_BASE||'').startsWith('https://'))throw Error('Open Connections on the desktop host to sign in.');
    return json(res,200,await connections.begin(b.id,{hostPort:server.address()?.port,includeAttempt:true}));
   }
   if(route==='/api/connections/cancel'&&req.method==='POST'){connections.cancel(b.id,b.attemptId);return json(res,200,{ok:true});}
   if(route==='/api/connections/disconnect'&&req.method==='POST'){await connections.disconnect(b.id);return json(res,200,{ok:true});}
   if(route==='/api/connections/read'&&req.method==='POST')return json(res,200,await connections.read(b.id));
   if(route==='/api/connections/browse'&&req.method==='POST')return json(res,200,await connections.browse(b.id,b.query,b.cursor));
   if(route==='/api/connections/item'&&req.method==='POST')return json(res,200,await connections.read(b.id,b.itemId,b.cursor));
   if(route==='/api/email/recent'&&req.method==='GET')return json(res,200,await connections.gmailRecent(url.searchParams.get('q')||''));
   if(route==='/api/email/thread'&&req.method==='GET')return json(res,200,await connections.gmailThread(url.searchParams.get('id')));
   if(route==='/api/triggers'&&req.method==='POST'){if(findProject(b.projectId).kind==='self')throw Error('Interface editing requires an interactive session.');return json(res,201,triggers.create(b));}
   if(route==='/api/triggers/action'&&req.method==='POST')return json(res,200,triggers.action(b.id,b.action));
   if(route==='/api/jobs/action'&&req.method==='POST'){const j=db.jobs.find(x=>x.id===b.id);if(!j)throw Error('Job not found');if(b.action!=='stop')throw Error('Unknown action');if(j.status==='queued'){j.status='stopped';j.updated=now();workspace.card({projectId:j.projectId,kind:'failure',title:'Cancelled · '+j.title,summary:'Queued background job cancelled.',runId:j.id,referenceIds:j.referenceIds});changed();}else if(j.status==='running'){j.cancelled=true;runs.get(j.id)?.kill();}return json(res,200,{ok:true});}
   if(route==='/api/pair/draft'&&req.method==='GET')return json(res,200,pair.draft({projectId:url.searchParams.get('project'),path:url.searchParams.get('path'),editorId:url.searchParams.get('editor')}));
   if(route==='/api/pair/edit'&&req.method==='POST')return json(res,200,pair.record(b));
   if(route==='/api/pair/discard'&&req.method==='POST'){pair.discard(b);return json(res,200,{ok:true});}
   if(route.startsWith('/api/pdf/')&&req.method==='GET'){
    const projectId=url.searchParams.get('project'),relative=url.searchParams.get('path'),page=url.searchParams.get('page')||1;
    const forReference=route==='/api/pdf/text'&&url.searchParams.get('reference')==='1';
    if(forReference)projectReferenceFile(findProject(projectId).path,relative,referenceFileLimit(db.settings));
    const f=pdfPath(safeFile,projectId,relative);
    if(route==='/api/pdf/text'){
     const result=pdfPageText(f,page);
     if(forReference)result.text=result.text.slice(0,80000);
     return json(res,200,result);
    }
    if(route==='/api/pdf/page'){const bytes=pdfPageImage(f,page);res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(bytes);}
    if(route==='/api/pdf/raw'){res.writeHead(200,{'Content-Type':'application/pdf','Content-Length':fs.statSync(f).size,'Content-Disposition':'inline','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return fs.createReadStream(f).pipe(res);}
   }
   if(route==='/api/image'&&req.method==='GET'){
    const rel=url.searchParams.get('path')||'',ext=path.extname(rel).toLowerCase(),mime={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml'}[ext];
    if(!mime)throw Error('Not an image');const f=safeFile(url.searchParams.get('project'),rel);
    if(ext==='.svg')res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; sandbox");
    if(fs.statSync(f).size>30_000_000)throw Error('Image too large');
    res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return fs.createReadStream(f).pipe(res);
   }
   if(route==='/api/video'&&['GET','HEAD'].includes(req.method)){
    const rel=url.searchParams.get('path')||'';
    if(!/\.mp4$/i.test(rel))throw Error('Only MP4 video is supported');
    const file=safeFile(url.searchParams.get('project'),rel);
    const stat=fs.statSync(file);
    if(!stat.isFile())throw Error('Select an MP4 file');
    const {size}=stat;
    const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
    let start=0,end=size-1,status=200;
    if(req.method==='GET'&&req.headers.range){
     const range=/^bytes=(\d*)-(\d*)$/i.exec(req.headers.range);
     if(range&&(range[1]||range[2])){
      start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]));
      end=range[1]&&range[2]?Math.min(end,Number(range[2])):end;
     }
     if(!range||(!range[1]&&!range[2])||start>=size||end<start){
      res.writeHead(416,{...headers,'Content-Range':'bytes */'+size});return res.end();
     }
     status=206;
     headers['Content-Range']=`bytes ${start}-${end}/${size}`;
    }
    res.writeHead(status,{...headers,'Content-Length':end-start+1});
    if(req.method==='HEAD'||size===0)return res.end();
    await pipelineBackup(fs.createReadStream(file,{start,end}),res).catch(error=>res.destroy(error));
    return;
   }
   if(route==='/api/references'&&req.method==='POST')return json(res,201,workspace.reference(b));
   if(route==='/api/references'&&req.method==='GET'){const pid=url.searchParams.get('project');findProject(pid);const rid=url.searchParams.get('id');if(rid){const ref=db.references.find(r=>r.projectId===pid&&r.id===rid);if(!ref)throw Error('Reference not found');return json(res,200,ref);}return json(res,200,db.references.filter(r=>r.projectId===pid).map(({text,...reference})=>reference));}
   if(route==='/api/inbox/action'&&req.method==='POST'){if(b.action==='clear-all')return json(res,200,workspace.clearInbox(b.projectId));if(b.action==='read-updates')return json(res,200,workspace.readUpdates(b.ids));if(b.action==='see-reviews')return json(res,200,workspace.markReviewsSeen(b.ids));const item=db.inbox.find(i=>i.id===b.id);if(item?.kind==='self-update'){if(b.action==='reject'&&db.selfEdit.candidate?.cardId===item.id)return json(res,200,selfEdit.reject(db.selfEdit.candidate.id));throw Error('Use Self edit to review and activate the interface.');}return json(res,200,workspace.decide(b.id,b.action,b.note));}
   if(route==='/api/inbox/scan'&&req.method==='POST')return json(res,200,workspace.scanReviews(b.projectId));
   if(route==='/api/artifacts'&&req.method==='GET')return json(res,200,workspace.artifacts(url.searchParams.get('project')));
   if(['/api/artifacts/open','/api/files/reveal'].includes(route)&&req.method==='POST'){
    const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const origin=req.headers.origin;
    if(!local||!origin||origin!=='http://'+req.headers.host||!['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname)||req.headers.forwarded||req.headers['x-forwarded-for']||req.headers['x-forwarded-host']||req.headers['x-forwarded-proto'])return json(res,403,{error:'Open files from Goodstuff-Work on this computer.'});
    if(route==='/api/files/reveal'){
     if(typeof b.projectId!=='string'||typeof b.path!=='string')throw Error('Choose a project file or folder');
     await openLocalFile(safeFile(b.projectId,b.path),'explorer',{allowDirectory:true});
     return json(res,200,{ok:true});
    }
    if(!['vscode','explorer'].includes(b.action))throw Error('Unknown artifact action');
    let target;
    if(typeof b.sessionId==='string'&&typeof b.fileId==='string'){
     const session=db.sessions.find(item=>item.id===b.sessionId);
     if(!session)throw Error('Session not found');
     const artifact=chatFiles.open(session,b.fileId);
     if(artifact.file.kind!=='artifact')throw Error('Select an artifact');
     target=artifact.target;
    }else if(typeof b.projectId==='string'&&typeof b.path==='string'&&b.path){
     target=workspace.artifactFile(b.projectId,b.path);
    }else throw Error('Select an artifact');
    await openLocalFile(target,b.action);
    return json(res,200,{ok:true});
   }
   if(route==='/api/diff/hunks'&&req.method==='GET')return json(res,200,workspace.diffHunks(url.searchParams.get('project'),url.searchParams.get('path')));
   if(route==='/api/search'&&req.method==='GET'){
    const q=(url.searchParams.get('q')||'').toLowerCase().slice(0,200),results=[];
    const projects=db.projects.filter(project=>!project.archivedAt).sort((a,b)=>Number(b.id===url.searchParams.get('project'))-Number(a.id===url.searchParams.get('project')));
    const shared=managedSkills.catalog();
    const matchesSkill=skill=>(skill.name+' '+skill.description).toLowerCase().includes(q.replace(/^\//,''));
    for(const skill of shared)if(matchesSkill(skill))results.push({kind:'skill',projectId:null,name:skill.name,detail:skill.description});
    for(const p of projects.slice(0,50)){
     for(const skill of skillsFor(p.path,shared))if(!['managed','builtin'].includes(skill.scope)&&matchesSkill(skill))results.push({kind:'skill',projectId:p.id,name:skill.name,detail:skill.description});
     for(const f of projectFiles(p.path,q).slice(0,35))results.push({kind:/\.(pdf|ipynb|md|html)$/i.test(f)?'artifact':'file',projectId:p.id,path:f,detail:p.name});
     if(results.length>=160)break;
    }
    return json(res,200,results.slice(0,160));
   }
   if(route==='/api/composer/context'&&req.method==='GET'){
    const pid=url.searchParams.get('project');
    const p=pid?activeProject(pid):null;
    return json(res,200,{skills:availableSkills(p?.path,url.searchParams.get('automation')!=='1').map(({name,description,scope})=>({name,description,scope})),files:p?projectFiles(p.path,url.searchParams.get('q')||''):[],references:p?db.references.filter(r=>r.projectId===p.id).map(({id,title,kind,locator})=>({id,title,kind,locator})):[]});
   }
   if(route==='/api/composer/models'&&req.method==='GET'){
    const agent=agents.find(a=>a.id===url.searchParams.get('agent'));if(!agent)throw Error('Unknown agent');
    return json(res,200,{models:agent.id==='pi'?piProviders.models():await modelsFor(agent)});
   }
   if(route==='/api/providers/discover'&&req.method==='POST')return json(res,200,{models:await piProviders.discover(b)});
   if(route==='/api/providers'){
    if(req.method==='GET')return json(res,200,piProviders.list());
    if(req.method==='POST')return json(res,201,piProviders.upsert(b));
    if(req.method==='PATCH')return json(res,200,piProviders.upsert(b,b.id));
    if(req.method==='DELETE'){piProviders.remove(b.id);return json(res,200,{ok:true});}
   }
   if(route==='/api/agents/refresh'&&req.method==='POST'){agents=specs.map(installed);return json(res,200,agents);}
   if(route==='/api/github/repositories'&&req.method==='POST'){
    const project=findProject(b.projectId), repository=githubRepository(b.repository);
    const saved=project.githubRepositories||[];
    project.githubRepositories=b.action==='remove'
     ?saved.filter(item=>item.toLowerCase()!==repository.toLowerCase())
     :saved.some(item=>item.toLowerCase()===repository.toLowerCase())?saved:[...saved,repository];
    changed();return json(res,200,project.githubRepositories);
   }
   if(route==='/api/github/push'&&req.method==='POST'){
    const project=findProject(b.projectId);
    const git=args=>gitCommand(project.path,args);
    let origin='';try{origin=await git(['remote','get-url','origin']);}catch{}
    const repository=publishRepository(project,origin);
    if(!repository||githubRepository(b.repository).toLowerCase()!==repository.toLowerCase())throw Error('Confirm the GitHub destination in the project overview before pushing.');
    const branch=await git(['symbolic-ref','--quiet','HEAD']);
    if(!branch.startsWith('refs/heads/'))throw Error('Check out a local branch before pushing');
    const credential=connections.githubPublishCredential();
    await gitCommand(project.path,['push','https://github.com/'+githubRepository(repository)+'.git',branch+':'+branch],githubGitEnvironment(credential?.token));
    return json(res,200,{branch:branch.slice(11)});
   }
   if(route==='/api/github/items'&&req.method==='GET'){
    const project=findProject(url.searchParams.get('project'));
    const repository=githubRepository(url.searchParams.get('repo'));
    if(!project.githubRepositories?.includes(repository))throw Error('Add this repository to the project first');
    return json(res,200,await githubItems(repository));
   }
   if(route==='/api/projects/pin'&&req.method==='POST'){
    const project=findProject(b.id);
    if(typeof b.pinned!=='boolean')throw Error('Pinned must be a boolean');
    project.pinned=b.pinned;changed();return json(res,200,project);
   }
   if(route==='/api/projects/archive'&&req.method==='POST'){
    const project=findProject(b.id);
    if(project.kind==='self')throw Error('Self edit cannot be archived');
    if(b.action==='archive'){
     if(!project.archivedAt){project.archivedAt=now();triggers.projectArchiveChanged(project.id);changed();}
    }else if(b.action==='restore'){
     if(project.archivedAt){project.archivedAt=null;for(const schedule of db.schedules.filter(item=>item.projectId===project.id&&item.enabled))schedule.nextRun=nextRun(schedule,new Date());triggers.projectArchiveChanged(project.id,true);changed();}
    }else throw Error('Unknown archive action');
    return json(res,200,{ok:true,project});
   }
   if(route==='/api/projects'&&req.method==='PATCH'){
    const project=findProject(b.id),name=String(b.name||'').trim();
    if(!name)throw Error('Project name required');
    const appearance=projectAppearance(b.appearance);
    const githubPublishRepo=b.githubRepository?githubRepository(b.githubRepository):null;
    Object.assign(project,{name,description:String(b.description||''),githubPublishRepo});
    saveProjectAppearance(project,appearance);
    if(githubPublishRepo&&!project.githubRepositories?.includes(githubPublishRepo))project.githubRepositories=[...(project.githubRepositories||[]),githubPublishRepo];
    changed();return json(res,200,project);
   }
   if(route==='/api/projects'&&req.method==='DELETE'){
    const project=findProject(b.id);
    if([...db.sessions,...db.jobs].some(item=>item.projectId===project.id&&runs.has(item.id)))throw Error('Stop active runs before removing the project');
    research.assertIdleProject(project.id);
    if(project.kind==='self')selfEdit.detach(project.id);
    const logo=path.join(logosDir,project.id);if(fs.existsSync(logo))fs.unlinkSync(logo);
    previews.disposeProject(project.id);
    projectContextFiles.removeProject(project.id);
    projectMemory.removeProject(project.id);
    council.removeProject(project.id);
    research.removeProject(project.id);
    for(const [key,terminal] of terminals)if(terminal.projectId===project.id){terminal.proc.kill();terminals.delete(key);}
    if(project.kind==='self'){
     for(const session of db.sessions.filter(item=>item.projectId===project.id)){
      session.projectId=null;session.referenceIds=[];
     }
    }else for(const session of db.sessions.filter(item=>item.projectId===project.id)){chatFiles.remove(session);removePiSession(session);}
    for(const key of ['projects','sessions','schedules','tabs','customTabs','triggers','jobs','references','inbox','edits']){
     if(Array.isArray(db[key]))db[key]=db[key].filter(item=>key==='projects'?item.id!==project.id:key==='sessions'&&project.kind==='self'?true:item.projectId!==project.id);
    }
    changed();return json(res,200,{ok:true});
   }
   if(route==='/api/projects'&&req.method==='POST'){
    const name=String(b.name||'').trim();if(!name)throw Error('Project name required');
    const appearance=projectAppearance(b.appearance);
    const githubPublishRepo=b.githubRepository?githubRepository(b.githubRepository):null;
    let dir;
    if(b.source==='github'){
     if(!githubPublishRepo)throw Error('Enter a GitHub repository to clone');
     const parent=b.path?existingFolder(b.path):path.join(data,'projects');
     const folder=githubPublishRepo.split('/')[1]+(b.path?'':'-'+id().slice(0,6));
     dir=path.join(parent,folder);await cloneProject(githubPublishRepo,dir);
    }
    else if(b.path){dir=existingFolder(b.path);}
    else{dir=path.join(data,'projects',name.replace(/[^a-zA-Z0-9 _-]/g,'_')+'-'+id().slice(0,6));fs.mkdirSync(dir,{recursive:true});}
    const p={id:id(),name,path:dir,description:String(b.description||''),created:now(),githubPublishRepo,githubRepositories:githubPublishRepo?[githubPublishRepo]:[]};saveProjectAppearance(p,appearance);db.projects.unshift(p);changed();return json(res,201,p);
   }
   if(route==='/api/image-generation'&&req.method==='POST')return json(res,202,startImageGeneration(b));
   if(route==='/api/sessions'&&req.method==='POST')return json(res,201,createSession(b));
   if(route==='/api/session/action'&&req.method==='POST'){
    const s=db.sessions.find(x=>x.id===b.id);if(!s)throw Error('Session not found');
    if(b.action==='delete'){
     if(runs.has(s.id))throw Error('Stop the session before deleting it');
     chatFiles.remove(s);
     removePiSession(s);
     db.sessions=db.sessions.filter(item=>item.id!==s.id);
     for(const item of db.inbox)if(item.sessionId===s.id)item.sessionId=null;
     changed();return json(res,200,{ok:true});
    }
     if(b.action==='permission'){
      const p=runs.get(s.id);if(!p?.replyPermission)throw Error('No OpenCode permission request is pending.');
      await p.replyPermission(String(b.permissionId||''),b.decision);return json(res,200,{ok:true});
     }
     if(b.action==='stop'){const p=runs.get(s.id);if(p){s.cancelled=true;p.kill();}return json(res,200,{ok:true});}
    if(b.action==='send'){pruneStandaloneChats();if(s.projectId&&activeProject(s.projectId).kind==='self')selfEdit.requireIdle();if(runs.has(s.id))throw Error('Session is already running');const t=String(b.prompt||'').trim();if(!t)throw Error('Message required');s.cancelled=false;if(b.mode)s.mode=b.mode==='plan'?'plan':'build';if(b.model!==undefined)s.model=validModel(b.model)?b.model:null;if(b.effort!==undefined)s.effort=validEffort(b.effort);const savedLibrary=libraryAttachments(b.libraryIds);const attachments=chatAttachments(b.attachments),refs=b.referenceIds||[];if(s.projectId)workspace.refs(s.projectId,refs);else if(refs.length)throw Error('Project references require a project');const files=[...chatFiles.saveUploads(s,b.uploads,now()),...chatFiles.saveLibraryFiles(s,savedLibrary,now())];s.referenceIds=refs;s.messages.push({role:'user',text:t,referenceIds:refs,at:now(),...(attachments.length?{attachments}:{}),...(files.length?{files}:{})});runSession(s,t,{referenceIds:refs,attachments,files});return json(res,200,s);}
   }
   if(route==='/api/session/file'&&req.method==='GET'){
    const session=db.sessions.find(item=>item.id===url.searchParams.get('session'));
    if(!session)throw Error('Session not found');
    const {file,target,mime}=chatFiles.open(session,url.searchParams.get('file'));
    if(file.format==='office'){
     const {officePreview}=await import('./office-preview.mjs');
     return json(res,200,await officePreview(target,file.name));
    }
    res.writeHead(200,{'Content-Type':mime,'Content-Length':fs.statSync(target).size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",...(url.searchParams.has('download')?{'Content-Disposition':'attachment; filename="'+file.name.replace(/[^a-zA-Z0-9 ._-]/g,'_')+'"'}:{})});
    return fs.createReadStream(target).pipe(res);
   }
   if(route==='/api/files/manage'&&req.method==='POST')return json(res,200,fileManagement.mutate(b));
   if(route==='/api/files'&&req.method==='GET'){
    const pid=url.searchParams.get('project');const rel=url.searchParams.get('path')||'';const f=safeFile(pid,rel);
    const stat=fs.statSync(f);
    if(stat.isDirectory())return json(res,200,{type:'directory',entries:fs.readdirSync(f,{withFileTypes:true}).filter(e=>!['.git','node_modules','dist'].includes(e.name)).map(e=>({name:e.name,directory:e.isDirectory()})).sort((a,b)=>Number(b.directory)-Number(a.directory)||a.name.localeCompare(b.name))});
    if(/\.pdf$/i.test(rel))return json(res,200,{type:'pdf',hash:stat.size+':'+stat.mtimeMs});
    if(/\.(png|jpe?g|webp|gif|svg)$/i.test(rel))return json(res,200,{type:'image',hash:stat.size+':'+stat.mtimeMs});
    if(/\.mp4$/i.test(rel))return json(res,200,{type:'video',hash:stat.size+':'+stat.mtimeMs});
    if(/\.(docx|xlsx)$/i.test(rel)){
     if(stat.size>10_000_000)throw Error('Office previews support files up to 10 MB');
     const {officePreview}=await import('./office-preview.mjs');
     return json(res,200,await officePreview(f));
    }
    if(stat.size>2_000_000)throw Error('File too large for editor');
    const bytes=fs.readFileSync(f);if(bytes.includes(0))throw Error('Binary file cannot be edited as text');
    return json(res,200,{type:'file',content:bytes.toString('utf8'),hash:digest(bytes)});
   }
   if(route==='/api/files'&&req.method==='PUT'){
    const f=safeFile(b.project,b.path);if(!fs.statSync(f).isFile())throw Error('Select a file');
    if(/\.mp4$/i.test(f))throw Error('Cannot save binary or oversized file as text');
    const before=fs.readFileSync(f);if(b.baseHash&&digest(before)!==b.baseHash)throw Error('File changed on disk. Reload or keep your draft before saving.');
    const content=String(b.content);if(content.length>2_000_000||/\.(pdf|png|jpe?g|webp|gif)$/i.test(f)||before.includes(0))throw Error('Cannot save binary or oversized file as text');
    fs.writeFileSync(f,content);pair.saved({projectId:b.project,path:b.path,editorId:b.editorId,content});
    if(before.toString('utf8')!==content)workspace.recordFile(b.project,b.path,before.toString('utf8'),content);
    return json(res,200,{ok:true,hash:digest(content)});
   }
   if(route==='/api/git/branch'&&req.method==='GET'){
    const p=findProject(url.searchParams.get('project'));
    const r=spawnSync('git',['symbolic-ref','--short','HEAD'],{cwd:p.path,encoding:'utf8',timeout:3000,windowsHide:true});
    if(r.status===0)return json(res,200,{branch:r.stdout.trim(),git:true});
    const head=spawnSync('git',['rev-parse','--short','HEAD'],{cwd:p.path,encoding:'utf8',timeout:3000,windowsHide:true});
    return json(res,200,{branch:head.status===0?'Detached '+head.stdout.trim():null,git:head.status===0});
   }
   if(route==='/api/diff'&&req.method==='GET'){
    const p=findProject(url.searchParams.get('project'));const r=spawnSync('git',['diff','--no-ext-diff','--'],{cwd:p.path,encoding:'utf8',maxBuffer:5_000_000});
    const status=spawnSync('git',['status','--short'],{cwd:p.path,encoding:'utf8'});
    const z=spawnSync('git',['status','--porcelain=v1','-z'],{cwd:p.path,encoding:'utf8'});
    const files=[];const parts=(z.stdout||'').split('\0');
    for(let i=0;i<parts.length;i++){const line=parts[i];if(!line)continue;files.push({status:line.slice(0,2),path:line.slice(3)});if(/[RC]/.test(line.slice(0,2)))i++;}
    return json(res,200,{git:status.status===0,status:status.stdout||'',diff:r.stdout||'',files});
   }
   if(route==='/api/diff/file'&&req.method==='GET'){
    const pid=url.searchParams.get('project'),rel=url.searchParams.get('path')||'',f=safeFile(pid,rel),p=findProject(pid);
    const original=spawnSync('git',['show','HEAD:'+rel.replaceAll('\\','/')],{cwd:p.path,encoding:'utf8',maxBuffer:2_000_000});
    const modified=fs.existsSync(f)&&fs.statSync(f).isFile()&&fs.statSync(f).size<=2_000_000?fs.readFileSync(f,'utf8'):'';
    return json(res,200,{original:original.status===0?original.stdout:'',modified});
   }
   if(route==='/api/schedules'&&req.method==='POST'){
    if(activeProject(b.projectId).kind==='self')throw Error('Interface editing requires an interactive session.');if(!String(b.prompt||'').trim())throw Error('Task prompt required');
    const s={id:id(),name:String(b.name||'Scheduled task'),projectId:b.projectId,agent:b.agent||'codex',prompt:String(b.prompt),frequency:b.frequency||'daily',nextRun:new Date(b.nextRun||Date.now()+60000).toISOString(),enabled:true};db.schedules.unshift(s);changed();return json(res,201,s);
   }
   if(route==='/api/schedules/action'&&req.method==='POST'){
    const s=db.schedules.find(x=>x.id===b.id);if(!s)throw Error('Schedule not found');
    if(b.action==='run')activeProject(s.projectId);
    if(b.action==='delete')db.schedules=db.schedules.filter(x=>x.id!==s.id);
    if(b.action==='toggle'){s.enabled=!s.enabled;if(s.enabled&&(!s.nextRun||Date.parse(s.nextRun)<Date.now()))s.nextRun=now();}
    if(b.action==='run')triggers.manual(s);changed();return json(res,200,{ok:true});
   }
   if(route==='/api/layout'&&req.method==='POST'){db.tabs=Array.isArray(b.tabs)?b.tabs:[];db.settings={...db.settings,...b.settings};save();return json(res,200,{ok:true});}
   return json(res,404,{error:'Not found'});
  }catch(e){return json(res,e.status||400,{error:e.message});}
 });
 const wss=new WebSocketServer({noServer:true});
 server.on('upgrade',async(req,socket,head)=>{if(new URL(req.url,'http://localhost').pathname!=='/ws'||!await verifiedRequest(req)){socket.destroy();return;}wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
 wss.on('connection',(ws,req)=>{
  ws.workCookie=workCookie(req);
  const deviceCookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('wb_device='))?.slice(10);
  ws.mobileDeviceId=mobilePairing.identity(deviceCookie);
  clients.add(ws);
  const recheck=setInterval(()=>void verifiedRequest(req).then(ok=>{if(!ok)ws.close(1008,'Account access revoked');}),15000);recheck.unref();
  ws.on('message',async raw=>{
   if(!await verifiedRequest(req)){ws.close(1008,'Account access revoked');return;}
   try{
    const m=JSON.parse(raw.toString());
    if(m.type==='terminal.open'){
     let t=terminals.get(m.id);
     if(!t){
      const p=activeProject(m.projectId);const shell=process.platform==='win32'?'powershell.exe':process.env.SHELL||'/bin/bash';
      const proc=pty.spawn(shell,[],{name:'xterm-256color',cols:100,rows:30,cwd:p.path,env:process.env});
      t={proc,buffer:'',projectId:m.projectId};terminals.set(m.id,t);
      proc.onData(text=>{t.buffer=(t.buffer+text).slice(-100000);broadcast('terminal.data',{id:m.id,text});});
      proc.onExit(()=>{terminals.delete(m.id);broadcast('terminal.exit',{id:m.id});});
     }
     ws.send(JSON.stringify({type:'terminal.replay',payload:{id:m.id,text:t.buffer}}));
    }
    if(m.type==='terminal.input')terminals.get(m.id)?.proc.write(String(m.text));
    if(m.type==='terminal.resize')terminals.get(m.id)?.proc.resize(Math.max(10,Math.min(500,m.cols)),Math.max(3,Math.min(200,m.rows)));
    if(m.type==='terminal.close'){terminals.get(m.id)?.proc.kill();terminals.delete(m.id);}
   }catch(e){ws.send(JSON.stringify({type:'error',payload:{error:e.message}}));}
  });
  ws.on('close',()=>{clearInterval(recheck);clients.delete(ws);});
 });
 let authTimer;
 server.listen(port,listenHost,()=>{agentBrowserOrigin='http://127.0.0.1:'+server.address().port;console.log('Workbench runtime listening on '+listenHost+':'+server.address().port);triggers.start();scheduleTimer=setInterval(runSchedules,15000);scheduleTimer.unref();
  authTimer=setInterval(()=>void workAuth.recheck().then(stopLockedWork),15000);authTimer.unref();
 });
 server.on('close',()=>{void mcp.close();connections.close();research.close();council.close();previews.close();clearInterval(chatCleanup);triggers.stop();clearInterval(scheduleTimer);clearInterval(authTimer);for(const j of db.jobs.filter(j=>j.status==='running')){j.cancelled=true;runs.get(j.id)?.kill();}});
 return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=startServer();
 const shutdown=()=>{
  for(const ws of clients)ws.terminate();
  for(const terminal of terminals.values())terminal.proc.kill();
  for(const child of runs.values())child.kill();
  server.close();server.closeAllConnections();
 };
 process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
}


