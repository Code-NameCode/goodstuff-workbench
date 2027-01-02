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

test('Blood Lang scopes its token and font application and preserves colliding custom presets',()=>{
 const [midnight,,blood]=themePresets;
 const values=new Map(),attributes=new Map();
 const root={
  style:{setProperty:(name,value)=>values.set(name,value),removeProperty:name=>values.delete(name)},
  setAttribute:(name,value)=>attributes.set(name,value),
  getAttribute:name=>attributes.get(name),
  removeAttribute:name=>attributes.delete(name),
  toggleAttribute:(name,on)=>on?attributes.set(name,''):attributes.delete(name)
 };
 applyTheme(midnight,root);
 const defaults=[...values];
 applyTheme(blood,root);
 assert.equal(attributes.get('data-theme'),'blood-lang');
 assert(attributes.has('data-blood-lang-font'));
 assert.equal(values.get('font-family'),'var(--blood-reading-font)');
 assert(!values.has('--bg'));
 applyTheme({...blood,font:'Lato'},root,{readingFontOverride:true});
 assert(!attributes.has('data-blood-lang-font'));
 assert.equal(values.get('font-family'),'Lato, sans-serif');
 applyTheme(midnight,root);
 assert.equal(attributes.size,0);
 assert.deepEqual(Object.fromEntries(values),Object.fromEntries(defaults));

 const custom={...midnight,id:'blood-lang',name:'My old theme'};
 const occupied={...midnight,id:'blood-lang-custom-1',name:'My other theme'};
 const storage={getItem:()=>JSON.stringify({active:'blood-lang',custom:[custom,occupied]})};
 const migrated=loadThemes(storage);
 assert.equal(migrated.active,'blood-lang-custom-2');
 assert.deepEqual(migrated.custom,[{...custom,id:'blood-lang-custom-2'},occupied]);
 assert.equal(loadThemes({getItem:()=>JSON.stringify({active:'blood-lang',custom:[]})}).active,'blood-lang');
});
