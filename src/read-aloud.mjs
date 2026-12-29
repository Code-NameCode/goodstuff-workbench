import {marked} from 'marked';

export function speechSegments(markdown){
 const template=document.createElement('template');
 template.innerHTML=marked.parse(markdown);
 template.content.querySelectorAll('pre,table,script,style').forEach(node=>node.remove());
 template.content.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,br').forEach(node=>{
  const text=node.textContent.trim();
  node.after(document.createTextNode(text&&!/[.!?。！？；;:]$/u.test(text)?'.\n':'\n'));
 });
 const text=template.content.textContent.replace(/\n\s*\./g,'\n').replace(/[^\S\n]+/g,' ').trim();
 const segmenter=new Intl.Segmenter(undefined,{granularity:'sentence'});
 const sentences=text.split('\n').flatMap(line=>Array.from(segmenter.segment(line),item=>item.segment));
 const segments=[];
 let current='';
 for(const sentence of sentences){
  const clean=sentence.trim();
  if(!clean)continue;
  if(current&&current.length+clean.length>360){segments.push(current);current='';}
  current+=(current?' ':'')+clean;
 }
 if(current)segments.push(current);
 // Keep inference requests within the model's context window, including long sentences.
 return segments.flatMap(segment=>{
  const chunks=[];
  while(segment.length>360){
   const boundary=segment.lastIndexOf(' ',360);
   const cut=boundary>100?boundary:360;
   chunks.push(segment.slice(0,cut).trim());
   segment=segment.slice(cut).trim();
  }
  if(segment)chunks.push(segment);
  return chunks;
 });
}

export function chooseSpeechVoice(voices,language){
 const locale=(language||'en').toLowerCase();
 const local=voices.filter(voice=>voice.localService&&voice.lang.toLowerCase().split('-')[0]===locale.split('-')[0]);
 const score=voice=>(/natural|neural|enhanced|premium/i.test(voice.name)?4:0)+(voice.lang.toLowerCase()===locale?2:0)+(voice.default?1:0);
 return local.sort((a,b)=>score(b)-score(a))[0];
}

