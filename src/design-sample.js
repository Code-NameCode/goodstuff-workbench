const defaults={accent:'#537be8',background:'#f5f6fa',text:'#202436',surface:'#ffffff',font:'system-ui',spacing:'20px',radius:'12px'};
export function sampleTokens(tokens){
 const result={...defaults};
 for(const {name,value} of tokens){
  const key=name.toLowerCase();
  const color=/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value);
  if(color){if(/accent|primary$/.test(key))result.accent=value;else if(/background|bg$/.test(key))result.background=value;else if(/surface|panel|card$/.test(key))result.surface=value;else if(/text|foreground/.test(key))result.text=value;}
  if(/font.*(family|body)|typography\.family/.test(key)&&/^[\w ,"'-]{1,100}$/.test(value))result.font=value;
  if(/spacing|radius|corner/.test(key)&&/^\d{1,2}(\.\d+)?(px|rem)?$/.test(value)){
   const v=/[a-z]$/.test(value)?value:value+'px';
   result[/radius|corner/.test(key)?'radius':'spacing']=v;
  }
 }
 return result;
}
export function designSample(tokens,fontCss=''){
 const t=sampleTokens(tokens);
 return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self';"><style>${fontCss}*{box-sizing:border-box}body{margin:0;background:${t.background};color:${t.text};font:15px/1.5 ${t.font};padding:${t.spacing}}nav{display:flex;justify-content:space-between;border-bottom:1px solid #8884;padding-bottom:16px}main{max-width:760px;margin:30px auto}h1{font-size:32px;line-height:1.15}small{opacity:.7}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:${t.spacing}}article{padding:${t.spacing};border:1px solid #8883;border-radius:${t.radius};background:${t.surface}}button{font:inherit;border:0;border-radius:${t.radius};background:${t.accent};color:white;padding:10px 18px}input{font:inherit;width:100%;border:1px solid #8886;border-radius:${t.radius};padding:10px;margin:8px 0 16px;background:${t.background};color:inherit}.tag{color:${t.accent}}label{display:block}a{color:${t.accent}}</style></head><body><nav><strong>Studio / Sample</strong><span>Overview · Projects</span></nav><main><small class="tag">YOUR NEXT IDEA</small><h1>A space for thoughtful work.</h1><p>See how this design feels across common interface elements.</p><div class="grid"><article><small>PROJECT</small><h2>Make something useful.</h2><p>A simple card with readable text and a clear next step.</p><button type="button">Explore project</button></article><article><h2>Stay in the loop</h2><label>Email address<input placeholder="you@example.com" type="email"></label><button type="button">Join the list</button><p><a href="#">View details →</a></p></article></div></main></body></html>`;
}
