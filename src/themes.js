export const bloodLangThemeId='blood-lang';
export const themePresets=[
 {id:'midnight',name:'Midnight',accent:'#65dfae',background:'#080808',text:'#f3f3f3',font:'Inter',size:14},
 {id:'daylight',name:'Daylight',accent:'#087c59',background:'#f5f6f8',text:'#20232a',font:'Inter',size:14},
 {id:bloodLangThemeId,name:'Blood Lang',accent:'#dc1f3a',background:'#080b0f',text:'#dee2e7',font:'Inter',size:14},
];
export const themeFonts=[
 {name:'Inter',css:'Inter, "Segoe UI", system-ui, sans-serif'},
 {name:'System',css:'system-ui, "Segoe UI", sans-serif'},
 {name:'Serif',css:'Georgia, "Times New Roman", serif'},
 {name:'Monospace',css:'Consolas, "Cascadia Code", monospace'},
 {name:'Lato',css:'Lato, sans-serif'},
 {name:'Source Serif',css:'"Source Serif", Georgia, serif'},
 {name:'JetBrains Mono',css:'"JetBrains Mono", monospace'},
 {name:'Custom',css:''},
];
const storageKey='wb-themes-v1';
const hex=/^#[0-9a-f]{6}$/i;
export function validTheme(t){
 return !!t&&typeof t.id==='string'&&typeof t.name==='string'&&t.name.trim().length>0&&t.name.length<=60
  &&[t.accent,t.background,t.text].every(c=>typeof c==='string'&&hex.test(c))
  &&themeFonts.some(f=>f.name===t.font)&&(t.font!=='Custom'||validFont(t.customFont))
  &&Number.isInteger(t.size)&&t.size>=12&&t.size<=22;
}
function validFont(value){return typeof value==='string'&&/^[\p{L}\p{N} _-]{1,80}$/u.test(value.trim());}
export function loadThemes(storage=localStorage){
 try{
  const saved=JSON.parse(storage.getItem(storageKey)||'null');
  const custom=Array.isArray(saved?.custom)?saved.custom.filter(t=>validTheme(t)&&!themePresets.some(p=>p.id===t.id&&p.id!==bloodLangThemeId)):[];
  let active=saved?.active;
  const usedIds=new Set([...themePresets,...custom].map(theme=>theme.id));
  let suffix=1;
  for(let i=0;i<custom.length;i++){
   if(custom[i].id!==bloodLangThemeId)continue;
   let id;
   do{id='blood-lang-custom-'+suffix++;}while(usedIds.has(id));
   usedIds.add(id);
   custom[i]={...custom[i],id};
   if(active===bloodLangThemeId)active=id;
  }
  if(!usedIds.has(active))active='midnight';
  return {active,custom,appearance:normalizeAppearance(saved?.appearance)};
 }catch{return {active:'midnight',custom:[],appearance:normalizeAppearance()};}
}
export function normalizeAppearance(value={}){
 const widths=['small','medium','wide'];
 return {composerWidth:widths.includes(value?.composerWidth)?value.composerWidth:'medium',chatWidth:widths.includes(value?.chatWidth)?value.chatWidth:'medium',...(themeFonts.some(f=>f.name===value?.font&&f.name!=='Custom')?{font:value.font}:{}),...(Number.isInteger(value?.size)&&value.size>=12&&value.size<=22?{size:value.size}:{})};
}
export function applyAppearance(value,root=document.documentElement){
 const a=normalizeAppearance(value),widths={small:'680px',medium:'940px',wide:'1440px'};
 root.style.setProperty('--composer-width',widths[a.composerWidth]);root.style.setProperty('--chat-width',widths[a.chatWidth]);
}
export function storeThemes(value,storage=localStorage){storage.setItem(storageKey,JSON.stringify(value));}
function mix(a,b,weight){
 const rgb=[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-weight)+parseInt(b.slice(i,i+2),16)*weight));
 return '#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('');
}
function luminance(hexColor){
 const [r,g,b]=[1,3,5].map(i=>{const c=parseInt(hexColor.slice(i,i+2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
 return .2126*r+.7152*g+.0722*b;
}
export function applyTheme(theme,root=document.documentElement,{readingFontOverride=false}={}){
 if(!validTheme(theme))return;
 const {background:bg,text,accent}=theme;
 const vars={
  '--bg':bg,'--side':mix(bg,text,.035),'--panel':mix(bg,text,.045),'--raised':mix(bg,text,.08),'--raise':mix(bg,text,.08),
  '--selected':mix(bg,text,.12),'--line':mix(bg,text,.17),'--text':text,'--soft-text':mix(bg,text,.88),
  '--muted':mix(bg,text,.68),'--accent':accent,'--focus':accent,'--blue':accent,
  '--font-scale':String(theme.size/14),
  'font-family':theme.font==='Custom'?'"'+theme.customFont.trim()+'", system-ui, sans-serif':themeFonts.find(f=>f.name===theme.font).css,
  '--on-accent':luminance(accent)>.179?'#101010':'#ffffff',
  'font-size':theme.size+'px','color-scheme':luminance(bg)>.45?'light':'dark'
 };
 const bloodLang=theme.id===bloodLangThemeId;
 if(bloodLang){
  root.setAttribute('data-theme',bloodLangThemeId);
  root.toggleAttribute('data-blood-lang-font',!readingFontOverride);
 }else if(root.getAttribute?.('data-theme')===bloodLangThemeId){
  root.removeAttribute('data-theme');
  root.removeAttribute('data-blood-lang-font');
 }
 for(const [key,value] of Object.entries(vars)){
  if(bloodLang&&key.startsWith('--')&&key!=='--font-scale')root.style.removeProperty(key);
  else if(bloodLang&&key==='font-family'&&!readingFontOverride)root.style.setProperty(key,'var(--blood-reading-font)');
  else root.style.setProperty(key,value);
 }
}
