import mammoth from 'mammoth';
import readExcel from 'read-excel-file/node';

export async function officePreview(file, name=file) {
 if (/\.docx$/i.test(name)) {
  const {value} = await mammoth.convertToHtml({path:file}, {externalFileAccess:false});
  return {type:'word', html:value};
 }
 const sheets = await readExcel(file);
 return {type:'spreadsheet',sheets:sheets.map(({sheet,data})=>({
  name:sheet, truncated:data.length>250||data.some(row=>row.length>50),
  rows:data.slice(0,250).map(row=>row.slice(0,50).map(cell=>cell instanceof Date?cell.toISOString().slice(0,10):cell))
 }))};
}
