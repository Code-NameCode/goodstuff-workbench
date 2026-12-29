import React from 'react';
import {Download} from 'lucide-react';
export default function StyledExports({kind,id}){
 const href=format=>'/api/styled-export?'+new URLSearchParams({kind,id,format});
 return <span className="styled-exports">
  <a className="secondary" href={href('html')} download><Download size={14}/> Styled HTML</a>
  <a className="secondary" href={href('md')} download><Download size={14}/> Styled Markdown</a>
  <a className="secondary" href={href('md-css')} download title="Markdown and stylesheet in a ZIP"><Download size={14}/> Markdown + CSS</a>
 </span>;
}
