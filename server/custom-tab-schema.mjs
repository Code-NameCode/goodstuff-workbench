export const tabTypes={
 whiteboard:{label:'Whiteboard',icon:'whiteboard',initial:()=>({nodes:[],edges:[]})},
 todo:{label:'To-Do List',icon:'todo',initial:()=>({items:[]})}
};
export const tabIcons=['whiteboard','todo','notes','star','chart','layers','flag','lightbulb'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=(v,max=4000)=>{if(typeof v!=='string'||v.length>max)throw Error('Invalid text.');return v;};
const key=v=>{if(typeof v!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))throw Error('Invalid item ID.');return v;};
const number=(v,min,max)=>{if(!Number.isFinite(v)||v<min||v>max)throw Error('Invalid coordinate or size.');return v;};
function list(v,convert){
 if(!Array.isArray(v)||v.length>2000)throw Error('Invalid item list.');
 const result=v.map(convert),ids=new Set(result.map(x=>x.id));
 if(ids.size!==result.length)throw Error('Duplicate item ID.');
 return result;
}
function node(n){
 if(!object(n)||!['text','sticky','shape'].includes(n.type))throw Error('Invalid whiteboard node.');
 const color=n.color??'#f5d76e';
 if(!/^#[0-9a-fA-F]{6}$/.test(color))throw Error('Invalid color.');
 return {id:key(n.id),type:n.type,text:text(n.text??''),x:number(n.x,-1000000,1000000),y:number(n.y,-1000000,1000000),width:number(n.width??180,40,2000),height:number(n.height??100,30,2000),color,...(n.type==='shape'?{shape:['rectangle','ellipse'].includes(n.shape)?n.shape:'rectangle'}:{})};
}
function task(t){
 if(!object(t)||!['low','medium','high'].includes(t.priority)||!['todo','in-progress','done'].includes(t.status))throw Error('Invalid task.');
 return {id:key(t.id),text:text(t.text),priority:t.priority,status:t.status};
}
export function validateTabState(type,state){
 if(!object(state))throw Error('Invalid tab state.');
 if(type==='todo')return {items:list(state.items,task)};
 if(type==='whiteboard'){
  const nodes=list(state.nodes,node),ids=new Set(nodes.map(n=>n.id));
  const edges=list(state.edges,e=>{if(!object(e)||!ids.has(e.from)||!ids.has(e.to)||e.from===e.to)throw Error('Invalid connection.');return {id:key(e.id),from:e.from,to:e.to};});
  return {nodes,edges};
 }
 throw Error('Unknown tab type.');
}
export function tabName(v){const s=text(v,100).trim();if(!s)throw Error('A tab name is required.');return s;}
