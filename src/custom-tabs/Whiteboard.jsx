import React,{useEffect,useRef,useState} from 'react';
import {Type,StickyNote,Square,Link,Trash2,Plus,Minus,LocateFixed} from 'lucide-react';
const uid=()=>crypto.randomUUID();
export default function Whiteboard({tab,operate}){
 const canvas=useRef(null),gesture=useRef(null);
 const [view,setView]=useState({x:32,y:32,z:1}),[preview,setPreview]=useState(null),[selected,setSelected]=useState(null),[connecting,setConnecting]=useState(false),[source,setSource]=useState(null),[editing,setEditing]=useState(null);
 const nodes=tab.state.nodes.map(n=>preview?.id===n.id?{...n,...preview}:n);
 const selectedNode=nodes.find(n=>n.id===selected);
 function put(item){return operate([{collection:'nodes',action:'upsert',item}]);}
 function add(type){
  const r=canvas.current.getBoundingClientRect(),n={id:uid(),type,text:type==='text'?'Text':type==='sticky'?'Note':'Shape',x:(r.width/2-view.x)/view.z-90,y:(r.height/2-view.y)/view.z-50,width:180,height:100,color:'#f5d76e',...(type==='shape'?{shape:'rectangle'}:{})};
  const origin={x:n.x,y:n.y};
  const overlaps=()=>nodes.some(other=>n.x<other.x+other.width+12&&n.x+n.width+12>other.x&&n.y<other.y+other.height+12&&n.y+n.height+12>other.y);
  for(let i=1;overlaps()&&i<2000;i++){n.x=origin.x;n.y=origin.y+i*112;}
  put(n).then(ok=>{if(ok){setSelected(n.id);setEditing(n.id);}});
 }
 function start(e,n){
  if(e.button!==0)return;
  e.stopPropagation();
  if(connecting){
   if(!source){setSource(n.id);setSelected(n.id);}else if(source!==n.id){operate([{collection:'edges',action:'upsert',item:{id:uid(),from:source,to:n.id}}]);setSource(null);setConnecting(false);}
   return;
  }
  if(editing===n.id)return;
  setSelected(n.id);gesture.current={kind:'node',id:n.id,x:e.clientX,y:e.clientY,nx:n.x,ny:n.y,z:view.z};canvas.current.setPointerCapture(e.pointerId);
 }
 function move(e){
  const g=gesture.current;if(!g)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(g.kind==='pan')setView(v=>({...v,x:g.vx+dx,y:g.vy+dy}));
  else {g.position={x:g.nx+dx/g.z,y:g.ny+dy/g.z};setPreview({id:g.id,...g.position});}
 }
 function end(e,cancel=false){
  const g=gesture.current;if(!g)return;gesture.current=null;
  if(g.kind==='node'&&g.position&&!cancel)put({id:g.id,...g.position});
  setPreview(null);
  if(canvas.current?.hasPointerCapture(e.pointerId))canvas.current.releasePointerCapture(e.pointerId);
 }
 function zoom(factor,px,py){
  setView(v=>{const z=Math.max(.2,Math.min(3,v.z*factor));return {z,x:px-(px-v.x)*z/v.z,y:py-(py-v.y)*z/v.z};});
 }
 useEffect(()=>{
  const el=canvas.current;
  const wheel=e=>{e.preventDefault();const r=el.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top);};
  el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
 },[]);
 function centerZoom(f){const r=canvas.current.getBoundingClientRect();zoom(f,r.width/2,r.height/2);}
 return <div className="custom-whiteboard">
  <div className="custom-board-tools">
   <button onClick={()=>add('text')} title="Add text"><Type size={16}/> Text</button>
   <button onClick={()=>add('sticky')} title="Add sticky note"><StickyNote size={16}/> Note</button>
   <button onClick={()=>add('shape')} title="Add shape"><Square size={16}/> Shape</button>
   <button aria-pressed={connecting} onClick={()=>{setConnecting(!connecting);setSource(null);setEditing(null);}}><Link size={16}/> Connect</button>
   <button onClick={()=>centerZoom(.8)} aria-label="Zoom out"><Minus size={15}/></button>
   <button onClick={()=>centerZoom(1.25)} aria-label="Zoom in"><Plus size={15}/></button>
   <button onClick={()=>setView({x:32,y:32,z:1})} aria-label="Reset view"><LocateFixed size={15}/></button>
  </div>
  {connecting&&<p className="custom-board-hint">{source?'Select the destination node.':'Select the first node to connect.'}</p>}
  {selectedNode&&!connecting&&<div className="custom-board-tools">
   <button onClick={()=>setEditing(selectedNode.id)}>Edit text</button>
   {selectedNode.type!=='text'&&<label>Color <input type="color" value={selectedNode.color} onChange={e=>put({id:selectedNode.id,color:e.target.value})}/></label>}
   {selectedNode.type==='shape'&&<select aria-label="Shape" value={selectedNode.shape} onChange={e=>put({id:selectedNode.id,shape:e.target.value})}><option value="rectangle">Rectangle</option><option value="ellipse">Ellipse</option></select>}
   <button aria-label="Delete node" onClick={()=>{operate([{collection:'nodes',action:'remove',id:selectedNode.id}]);setSelected(null);setEditing(null);}}><Trash2 size={15}/></button>
  </div>}
  <div className="custom-canvas" ref={canvas}
   onPointerDown={e=>{if(e.button!==0||e.target!==canvas.current)return;setSelected(null);setEditing(null);gesture.current={kind:'pan',x:e.clientX,y:e.clientY,vx:view.x,vy:view.y};canvas.current.setPointerCapture(e.pointerId);}}
   onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)}>
   <div className="custom-world" style={{transform:'translate('+view.x+'px,'+view.y+'px) scale('+view.z+')'}}>
    <svg className="custom-edges" aria-label="Connections">{tab.state.edges.map(edge=>{
     const a=nodes.find(n=>n.id===edge.from),b=nodes.find(n=>n.id===edge.to);if(!a||!b)return null;
     return <g key={edge.id}><line x1={a.x+a.width/2} y1={a.y+a.height/2} x2={b.x+b.width/2} y2={b.y+b.height/2}/><line className="edge-hit" x1={a.x+a.width/2} y1={a.y+a.height/2} x2={b.x+b.width/2} y2={b.y+b.height/2} onPointerDown={e=>{e.stopPropagation();if(confirm('Remove this connection?'))operate([{collection:'edges',action:'remove',id:edge.id}]);}}/></g>;
    })}</svg>
    {nodes.map(n=><div key={n.id} className={'custom-node '+n.type+(n.shape==='ellipse'?' ellipse':'')+(selected===n.id?' selected':'')}
     style={{left:n.x,top:n.y,width:n.width,height:n.height,background:n.type==='text'?undefined:n.color}}
     onPointerDown={e=>start(e,n)} onDoubleClick={()=>{setSelected(n.id);setEditing(n.id);}}>
     {editing===n.id?<textarea autoFocus defaultValue={n.text} maxLength={4000} onPointerDown={e=>e.stopPropagation()} onBlur={e=>{if(e.target.value!==n.text)put({id:n.id,text:e.target.value});setEditing(null);}}/>:<span>{n.text}</span>}
    </div>)}
   </div>
  </div>
 </div>;
}
