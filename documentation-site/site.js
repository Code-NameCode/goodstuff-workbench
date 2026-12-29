(() => {
  'use strict';
  const $=selector=>document.querySelector(selector);
  const menu=$('#menu'), sidebar=$('#sidebar');
  menu.addEventListener('click',()=>{
    const open=menu.getAttribute('aria-expanded')!=='true';
    menu.setAttribute('aria-expanded',String(open));
    sidebar.classList.toggle('open',open);
  });
  sidebar.addEventListener('click',event=>{
    if(event.target.closest('a')&&matchMedia('(max-width:720px)').matches){
      sidebar.classList.remove('open');menu.setAttribute('aria-expanded','false');
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&sidebar.classList.contains('open')){
      sidebar.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.focus();
    }
  });
  const toc=[...document.querySelectorAll('.toc [data-heading]')];
  function spy(){
    let active=toc[0];
    for(const link of toc){
      const heading=document.getElementById(link.dataset.heading);
      if(heading&&heading.getBoundingClientRect().top<=130)active=link;
    }
    for(const link of toc){
      link.classList.toggle('active',link===active);
      if(link===active)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
    for(const link of document.querySelectorAll('.mobile-toc [data-heading]')){
      const current=link.dataset.heading===active?.dataset.heading;
      link.classList.toggle('active',current);
      if(current)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
    }
  }
  addEventListener('scroll',spy,{passive:true});spy();
  const dialog=$('#search-dialog'), input=$('#search-input'), results=$('#search-results');
  const status=$('#search-status');
  const index=window.DOC_INDEX||[];
  const words=q=>q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  function highlight(target,text,terms){
    if(!terms.length){target.append(document.createTextNode(text));return;}
    const escaped=terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
    const regex=new RegExp('('+escaped.join('|')+')','gi');
    let last=0;
    for(const match of text.matchAll(regex)){
      target.append(document.createTextNode(text.slice(last,match.index)));
      const mark=document.createElement('mark');mark.textContent=match[0];target.append(mark);
      last=match.index+match[0].length;
    }
    target.append(document.createTextNode(text.slice(last)));
  }
  function search(){
    results.replaceChildren();
    const terms=words(input.value);
    if(!terms.length){status.textContent='Enter a term to search all sections.';return;}
    const matches=index.map(entry=>{
      const title=entry.title.toLowerCase(), text=entry.text.toLowerCase();
      return {entry,score:terms.every(t=>title.includes(t)||text.includes(t))?
        terms.reduce((n,t)=>n+(title.includes(t)?10:1),0):0};
    }).filter(x=>x.score).sort((a,b)=>b.score-a.score);
    status.textContent=matches.length+' matching sections'+(matches.length>40?' · showing 40':'');
    for(const {entry} of matches.slice(0,40)){
      const li=document.createElement('li'), a=document.createElement('a');
      const [page,hash]=entry.url.split('#');
      a.href=page+'?q='+encodeURIComponent(input.value.trim())+'#'+hash;
      const title=document.createElement('strong');highlight(title,entry.title,terms);a.append(title);
      const sub=document.createElement('small');sub.textContent=entry.section;a.append(sub);
      const offset=Math.max(0,entry.text.toLowerCase().indexOf(terms[0])-65);
      const snippet=document.createElement('span');
      highlight(snippet,(offset?'…':'')+entry.text.slice(offset,offset+230)+'…',terms);a.append(snippet);
      li.append(a);results.append(li);
    }
  }
  function openSearch(){if(!dialog.open)dialog.showModal();input.focus();search();}
  $('#search-open').addEventListener('click',openSearch);
  input.addEventListener('input',search);
  document.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();openSearch();}
    if(dialog.open&&event.key==='ArrowDown'&&document.activeElement===input){
      event.preventDefault();results.querySelector('a')?.focus();
    }else if(dialog.open&&['ArrowDown','ArrowUp'].includes(event.key)&&results.contains(document.activeElement)){
      event.preventDefault();
      const links=[...results.querySelectorAll('a')], n=links.indexOf(document.activeElement);
      if(n===0&&event.key==='ArrowUp')input.focus();
      else links[Math.max(0,Math.min(links.length-1,n+(event.key==='ArrowDown'?1:-1)))]?.focus();
    }
  });
  const query=new URLSearchParams(location.search).get('q');
  if(query){
    const terms=words(query), walker=document.createTreeWalker($('#content'),NodeFilter.SHOW_TEXT);
    const nodes=[];while(walker.nextNode())if(!walker.currentNode.parentElement.closest('pre,script,style'))nodes.push(walker.currentNode);
    for(const node of nodes){
      if(terms.some(t=>node.textContent.toLowerCase().includes(t))){
        const span=document.createElement('span');highlight(span,node.textContent,terms);node.replaceWith(span);
      }
    }
  }
  // Adjacent fenced examples become keyboard-operable tabs.
  const handled=new Set();
  for(const pre of document.querySelectorAll('main pre')){
    if(handled.has(pre)||pre.querySelector('.language-mermaid'))continue;
    const group=[pre];let next=pre.nextElementSibling;
    while(next?.tagName==='PRE'&&!next.querySelector('.language-mermaid')){group.push(next);next=next.nextElementSibling;}
    if(group.length<2)continue;
    const wrap=document.createElement('div');wrap.className='code-tabs';pre.before(wrap);
    const bar=document.createElement('div');bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Code examples');wrap.append(bar);
    const buttons=[];
    function select(n,focus=false){
      buttons.forEach((b,i)=>{b.setAttribute('aria-selected',String(i===n));b.tabIndex=i===n?0:-1;group[i].hidden=i!==n;});
      if(focus)buttons[n].focus();
    }
    group.forEach((item,i)=>{
      handled.add(item);
      const id='code-'+Math.random().toString(36).slice(2), b=document.createElement('button');
      b.id=id+'-tab';b.setAttribute('role','tab');b.setAttribute('aria-controls',id);
      b.textContent=item.querySelector('code')?.className.replace('language-','')||'Example '+(i+1);
      item.id=id;item.setAttribute('role','tabpanel');item.setAttribute('aria-labelledby',b.id);
      b.addEventListener('click',()=>select(i));
      b.addEventListener('keydown',event=>{
        if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
          event.preventDefault();select(event.key==='Home'?0:event.key==='End'?group.length-1:(i+(event.key==='ArrowRight'?1:-1)+group.length)%group.length,true);
        }
      });
      buttons.push(b);bar.append(b);wrap.append(item);
    });
    select(0);
  }
  // Local fallback for simple flowcharts if the Mermaid runtime is unavailable.
  const ns='http://www.w3.org/2000/svg';
  function svg(tag,attrs={},text){
    const el=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function diagram(source,number){
    const lines=source.trim().split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith('%%'));
    if(!/^flowchart\s+(LR|TD|TB)$/.test(lines[0]))throw Error('Unsupported Mermaid diagram syntax');
    const horizontal=lines[0].endsWith('LR'), nodes=new Map(), edges=[];
    function node(raw){
      const m=/^([A-Za-z][\w]*)(?:\[([^\]]+)\])?$/.exec(raw.trim());
      if(!m)throw Error('Unsupported Mermaid node');
      if(!nodes.has(m[1]))nodes.set(m[1],{label:m[2]||m[1],level:Infinity});
      else if(m[2])nodes.get(m[1]).label=m[2];
      return m[1];
    }
    for(const line of lines.slice(1)){
      const parts=line.replace(/;$/,'').split(/\s*-->\s*/);
      const ids=parts.map(node);
      for(let i=1;i<ids.length;i++)edges.push([ids[i-1],ids[i]]);
    }
    if(!nodes.size)throw Error('Empty diagram');
    const first=nodes.keys().next().value;nodes.get(first).level=0;
    const queue=[first];
    while(queue.length){
      const id=queue.shift(), level=nodes.get(id).level;
      for(const [a,b] of edges)if(a===id&&nodes.get(b).level>level+1){
        nodes.get(b).level=level+1;queue.push(b);
      }
    }
    const rows=new Map();
    for(const [id,n] of nodes){
      if(!Number.isFinite(n.level))n.level=0;
      if(!rows.has(n.level))rows.set(n.level,[]);
      rows.get(n.level).push(id);
    }
    const width=190,height=52,gapX=62,gapY=24;
    const maxLevel=Math.max(...rows.keys()), maxRow=Math.max(...[...rows.values()].map(r=>r.length));
    const w=horizontal?(maxLevel+1)*(width+gapX)+20:maxRow*(width+gapX)+20;
    const h=horizontal?maxRow*(height+gapY)+40:(maxLevel+1)*(height+gapY)+40;
    for(const [level,ids] of rows)ids.forEach((id,i)=>{
      const n=nodes.get(id);
      n.x=horizontal?20+level*(width+gapX):20+i*(width+gapX);
      n.y=horizontal?20+i*(height+gapY):20+level*(height+gapY);
    });
    const canvas=svg('svg',{viewBox:'0 0 '+w+' '+h,role:'img',tabindex:0,'aria-label':'Application architecture flowchart. Use arrow keys to pan.'});
    const defs=svg('defs'), marker=svg('marker',{id:'arrow-'+number,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:7,markerHeight:7,orient:'auto-start-reverse'});
    marker.append(svg('path',{d:'M 0 0 L 10 5 L 0 10 z',fill:'currentColor'}));defs.append(marker);canvas.append(defs);
    for(const [a,b] of edges){
      const p=nodes.get(a),q=nodes.get(b);
      const x1=horizontal?p.x+width:p.x+width/2,y1=horizontal?p.y+height/2:p.y+height;
      const x2=horizontal?q.x:q.x+width/2,y2=horizontal?q.y+height/2:q.y;
      const d=horizontal?'M '+x1+' '+y1+' C '+(x1+25)+' '+y1+' '+(x2-25)+' '+y2+' '+x2+' '+y2:
        'M '+x1+' '+y1+' L '+x2+' '+y2;
      canvas.append(svg('path',{d,fill:'none',stroke:'currentColor','stroke-width':1.5,'marker-end':'url(#arrow-'+number+')'}));
    }
    for(const n of nodes.values()){
      canvas.append(svg('rect',{x:n.x,y:n.y,width,height,rx:8,class:'diagram-node'}));
      canvas.append(svg('text',{x:n.x+width/2,y:n.y+height/2,'text-anchor':'middle','dominant-baseline':'middle'},n.label));
    }
    const box=document.createElement('div');box.className='diagram';
    const controls=document.createElement('div');controls.className='diagram-controls';
    let scale=1,x=0,y=0;
    function update(){canvas.setAttribute('viewBox',[x,y,w/scale,h/scale].join(' '));}
    canvas.addEventListener('keydown',event=>{
      const step=30/scale;
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();
      if(event.key==='ArrowLeft')x-=step;
      if(event.key==='ArrowRight')x+=step;
      if(event.key==='ArrowUp')y-=step;
      if(event.key==='ArrowDown')y+=step;
      update();
    });
    for(const [label,action] of [['Zoom in',()=>{scale=Math.min(4,scale*1.3);}],['Zoom out',()=>{scale=Math.max(1,scale/1.3);}],['Reset',()=>{scale=1;x=0;y=0;}]]){
      const b=document.createElement('button');b.textContent=label;b.addEventListener('click',()=>{action();update();});controls.append(b);
    }
    let drag;
    canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{
      if(!drag)return;
      const rect=canvas.getBoundingClientRect();
      x-=(e.clientX-drag.x)*(w/scale)/rect.width;y-=(e.clientY-drag.y)*(h/scale)/rect.height;
      drag={x:e.clientX,y:e.clientY};update();
    });
    canvas.addEventListener('pointerup',()=>{drag=null;});
    canvas.addEventListener('pointercancel',()=>{drag=null;});
    box.append(controls,canvas);return box;
  }
  function interactiveMermaid(markup,bind,container){
    const box=document.createElement('div');box.className='diagram';
    const controls=document.createElement('div');controls.className='diagram-controls';
    const drawing=document.createElement('div');drawing.innerHTML=markup;box.append(controls,drawing);
    const canvas=drawing.querySelector('svg');
    if(!canvas)return box;
    canvas.style.maxWidth='100%';canvas.setAttribute('tabindex','0');
    canvas.setAttribute('aria-label','Interactive diagram. Use arrow keys to pan.');
    const initial=(canvas.getAttribute('viewBox')||'0 0 800 400').split(/[ ,]+/).map(Number);
    let [x,y,w,h]=initial, scale=1;
    const update=()=>canvas.setAttribute('viewBox',[x,y,w/scale,h/scale].join(' '));
    function zoom(next){
      next=Math.max(1,Math.min(5,next));
      x+=(w/scale-w/next)/2;y+=(h/scale-h/next)/2;scale=next;update();
    }
    for(const [label,action] of [['Zoom in',()=>zoom(scale*1.3)],['Zoom out',()=>zoom(scale/1.3)],['Reset',()=>{[x,y,w,h]=initial;scale=1;update();}]]){
      const button=document.createElement('button');button.textContent=label;button.addEventListener('click',action);controls.append(button);
    }
    canvas.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();
      if(event.key==='ArrowLeft')x-=w/scale/20;
      if(event.key==='ArrowRight')x+=w/scale/20;
      if(event.key==='ArrowUp')y-=h/scale/20;
      if(event.key==='ArrowDown')y+=h/scale/20;
      update();
    });
    let drag;
    canvas.addEventListener('pointerdown',event=>{drag={x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);});
    canvas.addEventListener('pointermove',event=>{
      if(!drag)return;
      const rect=canvas.getBoundingClientRect();
      x-=(event.clientX-drag.x)*w/scale/rect.width;y-=(event.clientY-drag.y)*h/scale/rect.height;
      drag={x:event.clientX,y:event.clientY};update();
    });
    canvas.addEventListener('pointerup',()=>{drag=null;});
    canvas.addEventListener('pointercancel',()=>{drag=null;});
    // Mermaid supplies optional node interaction bindings.
    if(bind)requestAnimationFrame(()=>bind(drawing));
    return box;
  }
  if(window.mermaid)window.mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'neutral'});
  document.querySelectorAll('code.language-mermaid').forEach(async(code,i)=>{
    const pre=code.parentElement;
    try{
      let box;
      if(window.mermaid){
        const result=await window.mermaid.render('doc-diagram-'+i,code.textContent);
        box=interactiveMermaid(result.svg,result.bindFunctions,pre);
      }else box=diagram(code.textContent,i);
      const details=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent='Mermaid source';pre.before(box,details);details.append(summary,pre);
    }catch(error){
      const message=document.createElement('p');message.textContent=error.message+' — source shown below.';pre.before(message);
    }
  });
})();
