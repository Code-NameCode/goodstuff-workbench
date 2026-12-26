import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
function run(cmd,args,encoding){
 const r=spawnSync(cmd,args,{encoding,timeout:15000,maxBuffer:16_000_000,windowsHide:true});
 if(r.error?.code==='ENOENT')throw Error('PDF extraction requires Poppler (pdfinfo, pdftotext and pdftoppm) installed on the host PATH.');
 if(r.error||r.status!==0)throw Error('Unable to read this PDF. It may be encrypted, damaged or too large.');
 return r.stdout;
}
export function pdfPath(safeFile,pid,rel){
 if(!/\.pdf$/i.test(rel||'')||String(rel).split(/[\\/]/).some(x=>x.startsWith('.')))throw Error('Select a PDF file');
 const file=safeFile(pid,rel);const st=fs.statSync(file);if(!st.isFile()||st.size>100_000_000)throw Error('PDF is too large');
 const fd=fs.openSync(file,'r');try{const b=Buffer.alloc(5);fs.readSync(fd,b,0,5,0);if(b.toString()!=='%PDF-')throw Error('Not a valid PDF');}finally{fs.closeSync(fd)}
 return file;
}
export function pdfPageText(file,page=1){page=Number(page);if(!Number.isInteger(page)||page<1||page>10000)throw Error('Invalid PDF page');
 const info=run('pdfinfo',[file],'utf8'),pages=Number(info.match(/^Pages:\s*(\d+)/m)?.[1]||0);
 if(!pages||page>pages)throw Error('PDF page not found');
 return {page,pages,text:run('pdftotext',['-f',String(page),'-l',String(page),'-layout',file,'-'],'utf8').trim().slice(0,100000)};
}
export function pdfPageImage(file,page=1){page=Number(page);if(!Number.isInteger(page)||page<1||page>10000)throw Error('Invalid PDF page');return run('pdftoppm',['-f',String(page),'-l',String(page),'-r','100','-png','-singlefile',file],undefined);}
