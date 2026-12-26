import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {digest} from './workspace.mjs';

export function lineDelta(before,after){
 const a=String(before).split('\n'),b=String(after).split('\n');
 let start=0,end=0;
 while(start<a.length&&start<b.length&&a[start]===b[start])start++;
 while(end<a.length-start&&end<b.length-start&&a[a.length-1-end]===b[b.length-1-end])end++;
 return {startLine:start+1,endLine:a.length-end,removed:a.slice(start,a.length-end).join('\n'),added:b.slice(start,b.length-end).join('\n')};
}
export function createPair({db,findProject,safeFile,changed,broadcast}){
 function record(b){
  findProject(b.projectId);const f=safeFile(b.projectId,b.path);if(!fs.statSync(f).isFile())throw Error('Choose an existing file');
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(b.editorId||''))throw Error('Invalid editor ID');
  if(String(b.path).split(/[\\/]/).some(x=>x.startsWith('.')||/\.(pem|key|p12|pfx)$/i.test(x)))throw Error('Private files cannot be included in agent edit context');
  const base=String(b.base??''),content=String(b.content??'');
  if(base.length>2_000_000||content.length>2_000_000)throw Error('Editor content too large');
  const baseHash=digest(base),contentHash=digest(content);
  if(b.baseHash&&b.baseHash!==baseHash)throw Error('Invalid base revision');
  const delta=lineDelta(base,content);
  if(delta.removed.length+delta.added.length>250000)throw Error('Edit delta is too large for agent context; save the file and reference it instead.');
  const diskHash=digest(fs.readFileSync(f));
  const prev=db.edits.find(e=>e.projectId===b.projectId&&e.path===b.path&&e.editorId===b.editorId&&e.baseHash===baseHash&&!e.saved&&!e.discarded);
  if(prev&&prev.contentHash===contentHash)return prev;
  if(baseHash===contentHash){if(prev){prev.discarded=true;prev.version++;prev.updated=new Date().toISOString();changed();}return prev||null;}
  const removedCount=Math.max(0,delta.endLine-delta.startLine+1),addedCount=content.split('\n').length-base.split('\n').length+removedCount;
  const edit={removedCount,addedCount,id:prev?.id||randomUUID(),projectId:b.projectId,path:b.path,editorId:b.editorId,version:(prev?.version||0)+1,baseHash,contentHash,...delta,saved:false,conflict:diskHash!==baseHash,updated:new Date().toISOString()};
  if(prev)db.edits[db.edits.indexOf(prev)]=edit;else db.edits.unshift(edit);
  if(db.edits.length>1500)db.edits.splice(1500);
  changed();broadcast('pair.edit',{id:edit.id,projectId:edit.projectId,path:edit.path,version:edit.version});return edit;
 }
 function draft({projectId,path,editorId}){
  const e=db.edits.find(x=>x.projectId===projectId&&x.path===path&&x.editorId===editorId&&!x.saved&&!x.discarded);if(!e)return null;
  const f=safeFile(projectId,path),base=fs.readFileSync(f,'utf8');
  if(digest(base)!==e.baseHash)return {conflict:true,editId:e.id};
  const lines=base.split('\n');lines.splice(e.startLine-1,e.removedCount??Math.max(0,e.endLine-e.startLine+1),...(e.addedCount===0?[]:e.added.split('\n')));
  const content=lines.join('\n');return digest(content)===e.contentHash?{content,baseHash:e.baseHash,editId:e.id}:null;
 }
 function discard({projectId,path,editorId}){for(const e of db.edits)if(e.projectId===projectId&&e.path===path&&e.editorId===editorId&&!e.saved&&!e.discarded){e.discarded=true;e.version++;e.updated=new Date().toISOString();}changed();}
 function saved({projectId,path,editorId,content}){
  const hash=digest(content);for(const e of db.edits)if(e.projectId===projectId&&e.path===path&&e.editorId===editorId&&!e.saved&&!e.discarded&&e.contentHash===hash){e.saved=true;e.conflict=false;e.version++;e.updated=new Date().toISOString();}
  changed();broadcast('file.changed',{projectId,path,hash});
 }
 function pending(session){
  const seen=session.pairSeen||{},edits=db.edits.filter(e=>e.projectId===session.projectId&&(seen[e.id]||0)<e.version&&(!e.discarded||seen[e.id])).sort((a,b)=>a.updated.localeCompare(b.updated));
  const blocks=[],included={};let length=0;
  for(const e of edits){const status=e.discarded?'DISCARDED by user':e.saved?'SAVED on disk':e.conflict?'UNSAVED — disk has changed':'UNSAVED — not on disk yet';
   const block='File: '+e.path+' · '+status+' · lines '+e.startLine+'–'+Math.max(e.startLine,e.endLine)+'\n'+(e.discarded?'User discarded the previously shared edit.':('Removed:\n'+e.removed+'\nAdded:\n'+e.added));
   if(length+block.length>270000)break;
   blocks.push(block);included[e.id]=e.version;length+=block.length;
  }
  return {text:blocks.length?'\n\nUser edits since the last successful turn (manual changes, not agent work; unsaved edits have not been written to disk):\n'+blocks.join('\n\n---\n\n'):'',included};
 }
 function delivered(session,included){session.pairSeen={...(session.pairSeen||{}),...included};}
 return {record,draft,discard,saved,pending,delivered};
}
