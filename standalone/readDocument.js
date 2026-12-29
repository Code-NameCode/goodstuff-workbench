export async function readDocument(file){
 const ext=file.name.split('.').at(-1).toLowerCase();
 if(ext==='pdf'){
  const [{getDocument,GlobalWorkerOptions},{default:worker}]=await Promise.all([
   import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ]);
  GlobalWorkerOptions.workerSrc=worker;
  const task=getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
  try{
   const pdf=await task.promise;
   if(pdf.numPages>100)throw Error('PDFs must be 100 pages or fewer.');
   const pages=[];
   for(let n=1;n<=pdf.numPages;n++){
    const page=await pdf.getPage(n),text=await page.getTextContent();
    pages.push(text.items.map(item=>item.str||'').join(' '));
   }
   const result=pages.join('\n\n');
   if(!result.trim())throw Error('This PDF has no selectable text. Attach a photo of the page instead.');
   return result;
  }finally{await task.destroy();}
 }
 if(ext==='docx'){
  const {default:mammoth}=await import('mammoth');
  return (await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value;
 }
 if(ext==='xlsx'){
  const {default:readExcel}=await import('read-excel-file/browser');
  const sheets=await readExcel(file);
  return sheets.map(sheet=>sheet.sheet+'\n'+sheet.data.map(row=>row.map(cell=>cell??'').join('\t')).join('\n')).join('\n\n');
 }
 return file.text();
}
