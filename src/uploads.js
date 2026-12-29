export const attachmentTypes='.txt,.md,.markdown,.html,.htm,.csv,.json,.js,.ts,.css,.py,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.gif,.webp,.svg,.mp3,.wav,.mp4,.webm';
export const supportedUpload=name=>attachmentTypes.split(',').some(ext=>String(name).toLowerCase().endsWith(ext));
export const isFileDrag=transfer=>Array.from(transfer?.types||[]).includes('Files');

export function readUploads(files){
 return Promise.all(files.map(file=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve({name:file.name,size:file.size,data:reader.result.split(',')[1]});
  reader.onerror=()=>reject(Error('Could not read '+file.name));
  reader.readAsDataURL(file);
 })));
}
