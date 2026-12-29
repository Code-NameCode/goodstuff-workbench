import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
function fontData(){
 const file=['dist/fonts/Lato-Regular.ttf','public/fonts/Lato-Regular.ttf'].map(p=>path.join(root,p)).find(p=>fs.existsSync(p));
 if(!file)throw Error('Invoice font is unavailable. Rebuild Workbench.');
 const font=fs.readFileSync(file),tables={};
 for(let i=0;i<font.readUInt16BE(4);i++){
  const pos=12+i*16;tables[font.toString('ascii',pos,pos+4)]=font.readUInt32BE(pos+8);
 }
 const cmap=tables.cmap;
 let sub;
 for(let i=0;i<font.readUInt16BE(cmap+2);i++){
  const pos=cmap+4+i*8,offset=cmap+font.readUInt32BE(pos+4);
  if(font.readUInt16BE(offset)===4)sub=offset;
 }
 if(sub===undefined)throw Error('Invoice font is unsupported');
 const count=font.readUInt16BE(sub+6)/2,ends=sub+14,starts=ends+count*2+2,deltas=starts+count*2,ranges=deltas+count*2;
 const map=Buffer.alloc(65536*2);
 for(let i=0;i<count;i++){
  const start=font.readUInt16BE(starts+i*2),end=font.readUInt16BE(ends+i*2),delta=font.readInt16BE(deltas+i*2),range=font.readUInt16BE(ranges+i*2);
  for(let c=start;c<=end&&c<65535;c++){
   const offset=ranges+i*2+range+(c-start)*2;
   let glyph=range?(offset+2<=font.length?font.readUInt16BE(offset):0):c;
   if(!range||glyph)glyph=(glyph+delta)&65535;
   map.writeUInt16BE(glyph,c*2);
  }
 }
 return {font,map};
}
function hex(value){
 const out=Buffer.alloc(value.length*2);
 for(let i=0;i<value.length;i++)out.writeUInt16BE(value.charCodeAt(i),i*2);
 return out.toString('hex');
}
export function invoicePdf(invoice,logo){
 const {font,map}=fontData(),objects=[];
 const add=value=>{objects.push(Buffer.isBuffer(value)?value:Buffer.from(value));return objects.length;};
 const stream=(bytes,extra='')=>Buffer.concat([Buffer.from('<< /Length '+bytes.length+' '+extra+' >>\nstream\n'),bytes,Buffer.from('\nendstream')]);
 add('<< /Type /Catalog /Pages 2 0 R >>');
 add('');
 add('<< /Type /Font /Subtype /Type0 /BaseFont /Lato /Encoding /Identity-H /DescendantFonts [4 0 R] >>');
 add('<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Lato /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 5 0 R /CIDToGIDMap 7 0 R /DW 600 >>');
 add('<< /Type /FontDescriptor /FontName /Lato /Flags 32 /FontBBox [-600 -300 2200 1200] /ItalicAngle 0 /Ascent 1000 /Descent -250 /CapHeight 750 /StemV 80 /FontFile2 6 0 R >>');
 add(stream(font,'/Length1 '+font.length));add(stream(map));
 let imageId=0,imageWidth=0,imageHeight=0;
 if(logo){
  // The stored logo is a normalized JPEG. Read its frame dimensions for PDF placement.
  for(let offset=2;offset+8<logo.length;){
   const marker=logo[offset+1],length=logo.readUInt16BE(offset+2);
   if(marker===0xc0||marker===0xc2){imageHeight=logo.readUInt16BE(offset+5);imageWidth=logo.readUInt16BE(offset+7);break;}
   if(length<2)break;
   offset+=length+2;
  }
  if(imageWidth&&imageHeight)imageId=add(stream(logo,'/Type /XObject /Subtype /Image /Width '+imageWidth+' /Height '+imageHeight+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'));
 }
 const formatter=new Intl.NumberFormat('en',{style:'currency',currency:invoice.currency});
 const scale=10**formatter.resolvedOptions().maximumFractionDigits;
 const money=n=>formatter.format(n/scale);
 const lines=[['INVOICE '+invoice.number,20],['',10],[invoice.seller.name,14],[invoice.seller.email,11],[invoice.seller.location,11],[invoice.seller.website,11],['',10],
  ['Bill to',13],[invoice.client.name,12],[invoice.client.contact,11],[invoice.client.email,11],[invoice.client.address,11],['',10],
  ['Issued: '+invoice.issueDate+'     Due: '+invoice.dueDate,11],['',10],['Items',14]];
 for(const line of invoice.lines)lines.push([line.description,11],[String(line.quantity)+' x '+money(line.unit)+'     '+money(line.total),11],['',6]);
 lines.push(['Total: '+money(invoice.total),16]);
 const pages=[];let commands='',y=790;
 if(imageId){
  const scale=Math.min(130/imageWidth,55/imageHeight),width=imageWidth*scale,height=imageHeight*scale;
  commands+='q '+width+' 0 0 '+height+' '+(545-width)+' '+(790-height)+' cm /Logo Do Q\n';
  y=720;
 }
 function finish(){pages.push(commands);commands='';y=790;}
 for(const [value,size] of lines){
  for(const paragraph of String(value||'').split(/\r?\n/)){
   const width=Math.floor(490/(size*0.65)),chars=Array.from(paragraph);
   const chunks=chars.length?Array.from({length:Math.ceil(chars.length/width)},(_,i)=>chars.slice(i*width,(i+1)*width).join('')):[''];
   for(const chunk of chunks){
    if(y<55)finish();
    commands+='BT /F1 '+size+' Tf 50 '+y+' Td <'+hex(chunk)+'> Tj ET\n';y-=size+6;
   }
  }
 }
 finish();
 const pageIds=[];
 for(const commands of pages){
  const content=add(stream(Buffer.from(commands)));
  pageIds.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> '+(imageId?'/XObject << /Logo '+imageId+' 0 R >> ':'')+'>> /Contents '+content+' 0 R >>'));
 }
 objects[1]=Buffer.from('<< /Type /Pages /Count '+pageIds.length+' /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] >>');
 const chunks=[Buffer.from('%PDF-1.7\n')],offsets=[0];let length=chunks[0].length;
 objects.forEach((obj,i)=>{offsets.push(length);const bytes=Buffer.concat([Buffer.from((i+1)+' 0 obj\n'),obj,Buffer.from('\nendobj\n')]);chunks.push(bytes);length+=bytes.length;});
 const xref=length;
 chunks.push(Buffer.from('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF'));
 return Buffer.concat(chunks);
}
