import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTheme,loadThemes,storeThemes,themePresets,validTheme} from '../src/themes.js';

test('custom themes persist, validate and apply colors and typography',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const custom={...themePresets[0],id:'custom',name:'Ocean',background:'#102030',accent:'#80caff',font:'Custom',customFont:'Arial',size:18};
 assert(validTheme(custom));storeThemes({active:'custom',custom:[custom]},storage);
 assert.equal(loadThemes(storage).active,'custom');
 const css=new Map();applyTheme(custom,{style:{setProperty:(k,v)=>css.set(k,v)}});
 assert.equal(css.get('--bg'),'#102030');assert.equal(css.get('--accent'),'#80caff');
 assert.equal(css.get('font-size'),'18px');assert.match(css.get('font-family'),/Arial/);
 assert(!validTheme({...custom,customFont:'bad"; color:red'}));
 assert(!validTheme({...custom,size:100}));
 storeThemes({active:'missing',custom:[{...custom,background:'invalid'}]},storage);
 assert.deepEqual(loadThemes(storage),{active:'midnight',custom:[],appearance:{composerWidth:'medium',chatWidth:'medium'}});
});
