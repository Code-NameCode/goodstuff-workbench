export const attachmentTypes='.txt,.md,.markdown,.html,.htm,.csv,.json,.js,.ts,.css,.py,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.gif,.webp,.mp3,.wav,.mp4,.webm';

export function readUploads(files){
 return Promise.all(files.map(file=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve({name:file.name,size:file.size,data:reader.result.split(',')[1]});
  reader.onerror=()=>reject(Error('Could not read '+file.name));
  reader.readAsDataURL(file);
 })));
}
