import React,{useEffect,useLayoutEffect,useMemo,useRef,useState,useImperativeHandle,forwardRef,useId} from 'react';
import {AtSign,Slash,FileCode,BookOpen,ListChecks,CornerDownLeft,ArrowUp,ArrowDown} from 'lucide-react';

export const ComposerInput=forwardRef(function ComposerInput({value,onChange,projectId,api,onMode,onSkill,submit,onReference,placeholder="Ask Codex to do anything..."},ref){
 const input=useRef(null),list=useRef(null),menu=useRef(null),listId=useId(),[cursor,C]=useState(0),[focused,F]=useState(false),[dismissed,D]=useState(''),[index,I]=useState(0);
 const [context,S]=useState({skills:[],files:[],references:[]});
 const match=focused?value.slice(0,cursor).match(/(?:^|\s)([\/@])([^\s{}]*)$/):null;
 const trigger=match?match[1]+match[2]:'';
 const open=!!match&&trigger!==dismissed;

 // Size from the rendered text so wrapped lines, programmatic inserts and clears
 // follow the same eight-line cap.
 const resize=()=>{
  const el=input.current;if(!el)return;
  el.style.height='auto';
  const css=getComputedStyle(el);
  const limit=parseFloat(css.lineHeight)*8+parseFloat(css.paddingTop)+parseFloat(css.paddingBottom);
  el.style.height=Math.min(el.scrollHeight,limit)+'px';
 };
 useLayoutEffect(resize,[value]);
 useLayoutEffect(()=>{
  const el=input.current;if(!el)return;
  let width=el.clientWidth;
  const observer=new ResizeObserver(()=>{if(el.clientWidth!==width){width=el.clientWidth;resize();}});
  observer.observe(el);
  return()=>observer.disconnect();
 },[]);

 useImperativeHandle(ref,()=>({
  focus(){input.current?.focus();},
  insert(text){const el=input.current;if(!el)return;const a=el.selectionStart,b=el.selectionEnd;const prefix=a>0&&!/\s/.test(value[a-1])?' ':'';const next=value.slice(0,a)+prefix+text+value.slice(b);onChange(next);C(a+prefix.length+text.length);F(true);D('');requestAnimationFrame(()=>{el.focus();el.setSelectionRange(a+prefix.length+text.length,a+prefix.length+text.length);});}
 }),[value,onChange]);
 useEffect(()=>{
  if(!open)return;let live=true;
  const timer=setTimeout(()=>api('composer/context?project='+encodeURIComponent(projectId||'')+'&q='+encodeURIComponent(match[2])).then(v=>{if(live)S(v);}).catch(()=>{if(live)S({skills:[],files:[],references:[]});}),120);
  return()=>{live=false;clearTimeout(timer);};
 },[open,projectId,trigger,api]);
 const items=useMemo(()=>{
  if(!match)return [];
  const q=match[2].toLowerCase();
  if(match[1]==='/')return [
   {id:'plan',label:'/plan',detail:'Switch to planning mode',kind:'mode'},
   {id:'build',label:'/build',detail:'Switch to Auto-edit mode',kind:'mode'},
   ...context.skills.map(s=>({id:s.name,label:'/'+s.name,detail:s.description,kind:'skill'}))
  ].filter(x=>x.id.includes(q)).slice(0,12);
  return [...(context.references||[]).filter(r=>(r.title+' '+r.kind).toLowerCase().includes(q)).map(r=>({id:r.id,label:r.title,detail:r.kind+' · Captured reference',kind:'reference',reference:r})),...context.files.filter(f=>f.toLowerCase().includes(q)).slice(0,12).map(f=>({id:f,label:f,detail:'Project file',kind:/\.pdf$/i.test(f)?'pdf-file':'file',path:f}))].slice(0,12);
 },[trigger,context]);
 useEffect(()=>{I(0);},[trigger,context]);
 useLayoutEffect(()=>{
  const parent=list.current,active=parent?.children[index];
  if(!parent||!active)return;
  if(active.offsetTop<parent.scrollTop)parent.scrollTop=active.offsetTop;
  else if(active.offsetTop+active.offsetHeight>parent.scrollTop+parent.clientHeight)parent.scrollTop=active.offsetTop+active.offsetHeight-parent.clientHeight;
 },[index,open,items]);
 useLayoutEffect(()=>{
  if(!open||!menu.current||!list.current)return;
  const popup=menu.current,results=list.current,card=input.current.closest('.composer'),viewport=card.closest('.content');
  // Prefer the space above the composer. Adapt to a short viewport (including
  // the on-screen keyboard) without cutting off menu rows or their key hints.
  const place=()=>{
   const rect=card.getBoundingClientRect(),bounds=viewport.getBoundingClientRect();
   const bottom=Math.min(bounds.bottom,window.visualViewport?.height||window.innerHeight);
   const above=rect.top-bounds.top-18,below=bottom-rect.bottom-18;
   const chrome=popup.offsetHeight-results.offsetHeight;
   const wanted=chrome+Math.min(results.scrollHeight,264,window.innerHeight*.28);
   const side=above>=wanted||above>=below?'above':'below';
   popup.dataset.side=side;
   popup.style.setProperty('--mention-space',Math.max(44,(side==='above'?above:below)-chrome)+'px');
  };
  place();
  const observer=new ResizeObserver(place);observer.observe(card);observer.observe(viewport);
  window.visualViewport?.addEventListener('resize',place);
  return()=>{observer.disconnect();window.visualViewport?.removeEventListener('resize',place);};
 },[open,items,value]);
 function choose(item){
  if(!match)return;
  const start=cursor-trigger.length;
  const replacement=(item.kind==='mode'||item.kind==='skill'||item.kind==='reference'||item.kind==='pdf-file')?'':item.kind==='file'?'@{'+item.id+'} ':'/'+item.id+' ';
  if(item.kind==='mode')onMode(item.id);if(item.kind==='skill')onSkill?.(item.id);if(item.kind==='reference')onReference?.(item.reference);if(item.kind==='pdf-file')onReference?.({kind:'pdf-file',path:item.path});
  const next=value.slice(0,start)+replacement+value.slice(cursor);
  const pos=start+replacement.length;onChange(next);C(pos);D(trigger);F(true);
  requestAnimationFrame(()=>{input.current?.focus();input.current?.setSelectionRange(pos,pos);});
 }
 function key(e){
  if(open&&e.key==='Escape'){e.preventDefault();D(trigger);return;}
  if(open&&items.length){
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();I(i=>(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length);return;}
   if((e.key==='Enter'&&!e.ctrlKey&&!e.metaKey)||e.key==='Tab'){e.preventDefault();choose(items[index]||items[0]);return;}
  }
  const touch=window.matchMedia('(hover:none) and (pointer:coarse)').matches;
  if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&(!touch||e.ctrlKey||e.metaKey)){e.preventDefault();submit();}
 }
 const menuLabel=match?.[1]==='/'?'Skills and commands':'Project references';
 return <>
  {open&&<div className="mention-menu" ref={menu}>
   <div className="mention-heading"><span>{match[1]==='/'?<Slash size={15}/>:<AtSign size={15}/>} {menuLabel}</span><span className="mention-filter">{match[2]?'Filter: '+match[2]:'Type to filter'}</span></div>
   <div className="mention-list" ref={list} id={listId} role="listbox" aria-label={menuLabel}>
    {items.length?items.map((item,i)=>{const Icon=item.kind==='file'?FileCode:item.kind==='reference'?AtSign:item.kind==='mode'?ListChecks:BookOpen;return <button type="button" role="option" id={listId+'-'+i} aria-selected={i===index} key={item.kind+item.id} className={i===index?'highlight':''} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(item)}><span className="mention-icon"><Icon size={17}/></span><span className="mention-copy"><b>{item.label}</b><small>{item.detail}</small></span>{i===index&&<CornerDownLeft size={15} className="mention-enter"/>}</button>;}):<p>{match[1]==='/'?'No matching skills.':'No matching files.'}</p>}
   </div>
   <div className="mention-footer"><span><kbd><ArrowUp size={11}/></kbd><kbd><ArrowDown size={11}/></kbd> Navigate</span><span><kbd>Enter</kbd> Select</span><span><kbd>Esc</kbd> Close</span></div>
  </div>}
  <textarea ref={input} aria-label="Message" placeholder={placeholder} value={value}
   aria-autocomplete="list" aria-controls={open?listId:undefined} aria-activedescendant={open&&items[index]?listId+'-'+index:undefined}
   onFocus={()=>F(true)} onBlur={()=>F(false)} onSelect={e=>C(e.currentTarget.selectionStart)}
   onChange={e=>{onChange(e.target.value);C(e.target.selectionStart);D('');F(true);}} onKeyDown={key}/>
 </>;
});
