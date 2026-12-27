const fs=require('node:fs');
const path=require('node:path');

async function main(){
 const [action,...args]=process.argv.slice(2);
 const names=['navigate','inspect','screenshot','click','fill'];
 if(!names.includes(action))throw Error('Use navigate URL, inspect, screenshot [file], click selector, or fill selector value.');
 const properties=action==='navigate'?{url:args[0]}:action==='click'?{selector:args[0]}:action==='fill'?{selector:args[0],value:args[1]}:{};
 const response=await fetch(process.env.GOODSTUFF_BROWSER_URL,{method:'POST',headers:{Authorization:'Bearer '+process.env.GOODSTUFF_BROWSER_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:action,arguments:properties}})});
 if(!response.ok)throw Error('Browser request failed ('+response.status+').');
 const result=(await response.json()).result;
 if(result.isError)throw Error(result.content[0].text);
 const item=result.content[0];
 if(item.type==='image'){
  const root=path.resolve(process.cwd()),file=path.resolve(args[0]||path.join(__dirname,'browser-screenshot.png'));
  if(args[0]&&(process.env.GOODSTUFF_BROWSER_PLAN==='1'||!file.startsWith(root+path.sep)))throw Error('Save screenshots inside the current workspace in build mode.');
  fs.writeFileSync(file,Buffer.from(item.data,'base64'));
  console.log('Screenshot saved to '+file);
 }else console.log(item.text);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
