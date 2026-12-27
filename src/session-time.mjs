export function sessionAge(value,clock=Date.now()){
 if(!value)return '—';
 const minutes=Math.max(0,Math.floor((clock-Date.parse(value))/60000));
 const weeks=Math.floor(minutes/10080);
 if(weeks>=1)return weeks+' week'+(weeks===1?'':'s')+' ago';
 if(minutes<1)return 'Just now';
 if(minutes<60)return minutes+'m ago';
 if(minutes<1440)return Math.floor(minutes/60)+'h ago';
 return new Date(value).toLocaleDateString();
}

export const byActivity=sessions=>[...sessions].sort((a,b)=>String(b.updated||b.created).localeCompare(String(a.updated||a.created)));
