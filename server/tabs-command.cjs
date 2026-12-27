async function main(){
 const [name,argument='{}']=process.argv.slice(2);
 const json=argument==='-'?require('node:fs').readFileSync(0,'utf8'):argument;
 if(!['create_tab','list_tabs','read_tab','update_tab','delete_tab'].includes(name))throw Error('Specify a tab tool name and a JSON argument object.');
 const response=await fetch(process.env.GOODSTUFF_TABS_URL,{method:'POST',headers:{Authorization:'Bearer '+process.env.GOODSTUFF_TABS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:JSON.parse(json)}})});
 if(!response.ok)throw Error('Tab request failed ('+response.status+').');
 const result=(await response.json()).result;
 if(result.isError)throw Error(result.content[0].text);
 console.log(result.content[0].text);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
