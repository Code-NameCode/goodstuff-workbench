import {createTwoFilesPatch,parsePatch} from 'diff';

export function makeChangePatch(before,after,path='file'){
 before=before||'';after=after||'';
 if(before.length+after.length>200000)return undefined;
 return createTwoFilesPatch(path,path,before,after,'','',{context:3,timeout:150,maxEditLength:500});
}

export function changePreview(text){
 const value=String(text||'').replace(/\r\n/g,'\n');
 let patch=value;
 const start=value.search(/^Before:\n/m);
 if(start>=0){
  const valueAfterHeading=value.slice(start);
  const marker=valueAfterHeading.includes('\n\nAfter:\n')?'\n\nAfter:\n':'\nAfter:\n';
  const separator=valueAfterHeading.indexOf(marker,8);
  if(separator<0)return null;
  const before=valueAfterHeading.slice(8,separator),after=valueAfterHeading.slice(separator+marker.length);
  patch=makeChangePatch(before,after);
  if(patch===undefined)return {unavailable:true};
 }
 if(!/^@@ /m.test(patch))return null;
 try{
  const files=parsePatch(patch);
  const hunks=[];
  let added=0,removed=0;
  for(const file of files)for(const h of file.hunks){
   let old=h.oldStart,next=h.newStart;
   const rows=[];
   for(const line of h.lines){
    const type=line[0],content=line.slice(1);
    if(type==='\\')continue;
    if(type==='-'){rows.push({type,old:old++,text:content});removed++;}
    else if(type==='+'){rows.push({type,next:next++,text:content});added++;}
    else if(type===' '){rows.push({type,old:old++,next:next++,text:content});}
   }
   hunks.push({oldStart:h.oldStart,newStart:h.newStart,rows});
  }
  return hunks.length?{hunks,added,removed}:null;
 }catch{return null;}
}
