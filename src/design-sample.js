const defaults={accent:'#537be8',background:'#f5f6fa',text:'#202436',surface:'#ffffff',font:'system-ui',spacing:'20px',radius:'12px'};
const hex=/^#(?:[\da-f]{3}|[\da-f]{6})$/i;
function luminance(color){
 const h=color.slice(1),s=h.length===3?[...h].map(c=>c+c).join(''):h;
 const rgb=[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function readable(bg,preferred){return contrast(bg,preferred)>=4.5?preferred:contrast(bg,'#ffffff')>=contrast(bg,'#000000')?'#ffffff':'#000000';}
export function sampleTokens(tokens){
 const result={...defaults},values=new Map(tokens.map(t=>[t.name,t.value]));
 function resolve(value,depth=0){
  const ref=/^\{([\w.-]+)\}$/.exec(value||'');
  return ref&&depth<5?resolve(values.get(ref[1]),depth+1):value;
 }
 const roles={accent:['accent','primary','brand'],background:['background','bg','canvas'],surface:['surface','card','panel'],text:['text','foreground','onbackground']};
 const backgrounds=tokens.filter(t=>roles.background.includes(t.name.toLowerCase().split(/[._-]+/).at(-1))&&hex.test(t.value||''));
 const darkOnly=backgrounds.some(t=>t.name.toLowerCase().split(/[._-]+/).includes('dark'))
  &&!backgrounds.some(t=>!t.name.toLowerCase().split(/[._-]+/).includes('dark'));
 for(const [role,aliases] of Object.entries(roles)){
  let best=-1;
  for(const {name,value} of tokens){
   const parts=name.toLowerCase().split(/[._-]+/),last=parts.at(-1),v=resolve(value);
   if(!hex.test(v||'')||parts.includes(darkOnly?'light':'dark')||!aliases.includes(last))continue;
   if(parts.some(p=>['border','shadow','hover','disabled','muted','inverse'].includes(p)))continue;
   const score=(parts.includes('light')?4:0)+(parts.includes('colors')||parts.includes('color')?2:0)+(aliases.length-aliases.indexOf(last))/10;
   if(score>best){result[role]=v;best=score;}
  }
 }
 for(const {name,value} of tokens){
  const key=name.toLowerCase(),v=resolve(value);
  if(/(?:^|\.)(?:font\.body|typography\.family|fontfamily|font-family)$/.test(key)&&/^[\w ,'"-]{1,100}$/.test(v||''))result.font=v;
  if(/(?:^|\.)(?:radius|rounded|corners)(?:\.(?:md|medium|default))?$/.test(key)&&/^\d{1,2}(?:\.\d+)?(?:px|rem)?$/.test(v||''))result.radius=/[a-z]$/.test(v)?v:v+'px';
 }
 return result;
}
export function designSample(tokens,fontCss=''){
 const t=sampleTokens(tokens),bodyText=readable(t.background,t.text),cardText=readable(t.surface,t.text);
 const accentText=readable(t.background,t.accent),buttonText=readable(t.accent,t.text);
 return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self';"><style>${fontCss}
 *{box-sizing:border-box}body{margin:0;background:${t.background};color:${bodyText};font:15px/1.5 ${t.font};padding:20px}
 nav{display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap;border-bottom:1px solid #8884;padding-bottom:16px}
 main{max-width:760px;margin:28px auto}h1{font-size:clamp(24px,5vw,36px);line-height:1.15}h2{line-height:1.25}small{opacity:.8}
 .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:16px}
 article{padding:18px;border:1px solid #8885;border-radius:${t.radius};background:${t.surface};color:${cardText};min-width:0}
 button{font:inherit;border:0;border-radius:${t.radius};background:${t.accent};color:${buttonText};padding:10px 18px}
 input{font:inherit;width:100%;border:1px solid #8888;border-radius:${t.radius};padding:10px;margin:8px 0 16px;background:${t.background};color:${bodyText}}
 .tag{color:${accentText}}label{display:block}a{color:inherit;text-decoration:underline}
 </style></head><body><nav><strong>Studio / Sample</strong><span>Overview · Projects</span></nav><main><small class="tag">YOUR NEXT IDEA</small><h1>A space for thoughtful work.</h1><p>See how this design feels across common interface elements.</p><div class="grid"><article><small>PROJECT</small><h2>Make something useful.</h2><p>A simple card with readable text and a clear next step.</p><button type="button">Explore project</button></article><article><h2>Stay in the loop</h2><label>Email address<input placeholder="you@example.com" type="email"></label><button type="button">Join the list</button><p><a href="#">View details →</a></p></article></div></main></body></html>`;
}
