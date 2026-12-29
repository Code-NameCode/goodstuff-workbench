import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

const pathFromRoot=relative=>fileURLToPath(new URL(relative,import.meta.url));

export default defineConfig({
 root:pathFromRoot('./standalone/'),
 base:'./',
 plugins:[react(),{
  name:'standalone-offline-shell',
  generateBundle(_options,bundle){
   const version=createHash('sha256');
   const publicAssets=['icon.svg','brand-mark.svg','icon-32.png','icon-192.png','icon-512.png','startup.svg','licenses/material-icon-theme.txt','fonts/Lato-Regular.ttf.license.txt','fonts/SourceSerif.ttf.license.txt','fonts/JetBrainsMono.ttf.license.txt'];
   for(const file of publicAssets){
    const source=readFileSync(pathFromRoot('./public/'+file));
    this.emitFile({type:'asset',fileName:file,source});
    version.update(source);
   }
   const files=['index.html',...Object.keys(bundle),'manifest.webmanifest',...publicAssets];
   const worker=readFileSync(pathFromRoot('./standalone/sw-template.js'),'utf8');
   for(const file of ['index.html','public/manifest.webmanifest'])version.update(readFileSync(pathFromRoot('./standalone/'+file)));
   const revision=version.update(JSON.stringify(files)).update(worker).digest('hex').slice(0,16);
   this.emitFile({type:'asset',fileName:'sw.js',source:worker.replace('__CACHE_VERSION__',revision).replace('__SHELL_FILES__',JSON.stringify([...new Set(files)]))});
  },
 }],
 build:{outDir:pathFromRoot('./dist/standalone/'),emptyOutDir:true},
});
