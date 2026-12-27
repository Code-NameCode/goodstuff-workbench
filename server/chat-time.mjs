export function messageTime(value){
 if(!value)return null;
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return null;
 return {iso:date.toISOString(),label:date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),
  title:date.toLocaleString()};
}
export function thoughtDuration(events=[],now=Date.now()){
 const ranges=events.filter(e=>e.type==='thinking'&&Number.isFinite(e.startedAt))
  .map(e=>[e.startedAt,Number.isFinite(e.endedAt)?e.endedAt:e.status==='running'?now:e.startedAt])
  .filter(([a,b])=>b>=a).sort((a,b)=>a[0]-b[0]);
 if(!ranges.length)return null;
 let total=0,start=ranges[0][0],end=ranges[0][1];
 for(const [a,b] of ranges.slice(1)){if(a<=end)end=Math.max(end,b);else{total+=end-start;start=a;end=b;}}
 return Math.max(1,Math.round((total+end-start)/1000));
}
export function durationLabel(seconds){
 if(seconds==null)return '';
 const mins=Math.floor(seconds/60),rest=seconds%60;
 return mins?mins+'m '+rest+'s':seconds+'s';
}
