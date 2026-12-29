import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createChatFiles} from '../server/chat-files.mjs';
test('saved Library files bypass browser upload limits and remain readable snapshots',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wb-library-files-'));
 const files=createChatFiles(dir),session={id:'fixture',messages:[]};
 const bytes=Buffer.alloc(3_000_000,65);
 assert.throws(()=>files.saveUploads(session,[{name:'large.txt',data:bytes.toString('base64')}],new Date().toISOString()));
 const saved=files.saveLibraryFiles(session,[{name:'large.txt',bytes}],new Date().toISOString());
 session.messages=[{files:saved}];
 assert.equal(fs.readFileSync(files.open(session,saved[0].id).target).length,bytes.length);
 assert.throws(()=>files.saveLibraryFiles(session,[{name:'bad.exe',bytes:Buffer.from('x')}],new Date().toISOString()));
});
