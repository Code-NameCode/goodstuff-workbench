import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadMcpConfig,mcpConfigPath,validMcpName} from '../server/mcp-config.mjs';

function fixture(t,servers){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-mcp-config-')),file=path.join(dir,'mcp.json');
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.writeFileSync(file,JSON.stringify({mcpServers:servers}));return {dir,file};
}
test('loads standard server entries and expands explicitly referenced environment variables',t=>{
 const tokenRef='$'+'{TOKEN}';
 const {file}=fixture(t,{local:{command:'npx',args:['server'],env:{TOKEN:tokenRef}},
  remote:{url:'https://example.org/mcp',headers:{Authorization:'Bearer '+tokenRef}}});
 const {servers}=loadMcpConfig(file,{TOKEN:'private-value'});
 assert.equal(servers.get('local').env.TOKEN,'private-value');
 assert.equal(servers.get('remote').headers.Authorization,'Bearer private-value');
 assert.equal(servers.get('remote').transport,'http');
 assert.equal(validMcpName('__proto__'),false);
 assert.throws(()=>loadMcpConfig(file,{}),/reference is missing/);
});
test('rejects unsafe transports and invalid config without echoing secrets',t=>{
 const {file}=fixture(t,{bad:{url:'http://example.org/mcp?token=secret'}});
 assert.throws(()=>loadMcpConfig(file),e=>/HTTPS/.test(e.message)&&!e.message.includes('secret'));
 fs.writeFileSync(file,JSON.stringify({mcpServers:{bad:{url:'http://127.0.0.1:1234/mcp'}}}));
 assert.throws(()=>loadMcpConfig(file),/allowLocal/);
 fs.writeFileSync(file,JSON.stringify({mcpServers:{bad:{url:'https://example.org',headers:{Authorization:'bad\r\nheader'}}}}));
 assert.throws(()=>loadMcpConfig(file),/headers/);
 assert.throws(()=>mcpConfigPath('x','relative.json'),/absolute/);
});
