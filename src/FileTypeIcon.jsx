import React from 'react';
import {File,Folder,FolderOpen} from 'lucide-react';

const icons=import.meta.glob('./file-icons/*.svg',{eager:true,query:'?url',import:'default'});
const extensions={
 astro:'astro',mp3:'audio',wav:'audio',ogg:'audio',flac:'audio',m4a:'audio',
 c:'c',h:'c',cpp:'cpp',cc:'cpp',hpp:'cpp',cs:'csharp',css:'css',dart:'dart',
 ex:'elixir',exs:'elixir',go:'go',graphql:'graphql',gql:'graphql',html:'html',htm:'html',
 png:'image',jpg:'image',jpeg:'image',gif:'image',webp:'image',svg:'image',ico:'image',
 java:'java',js:'javascript',mjs:'javascript',cjs:'javascript',jsx:'jsx',json:'json',
 kt:'kotlin',kts:'kotlin',less:'less',lua:'lua',md:'markdown',markdown:'markdown',
 pdf:'pdf',php:'php',ppt:'powerpoint',pptx:'powerpoint',ps1:'powershell',prisma:'prisma',
 proto:'proto',py:'python',rb:'ruby',rs:'rust',scss:'scss',sass:'scss',sh:'shell',
 sql:'sql',svelte:'svelte',swift:'swift',csv:'table',tsv:'table',txt:'text',toml:'toml',
 ts:'typescript',tsx:'tsx',mp4:'video',mov:'video',webm:'video',doc:'word',docx:'word',
 xml:'xml',yml:'yaml',yaml:'yaml',vue:'vue'
};
const names={
 'readme':'readme','readme.md':'readme','changelog.md':'changelog','license':'license',
 'license.md':'license','license.txt':'license','package.json':'npm','package-lock.json':'lock',
 'yarn.lock':'lock','pnpm-lock.yaml':'lock','bun.lock':'lock','tsconfig.json':'tsconfig',
 'dockerfile':'docker','.dockerignore':'docker','.editorconfig':'editorconfig',
 '.gitignore':'git','.gitattributes':'git','makefile':'makefile','vite.config.js':'vite',
 'vite.config.ts':'vite','vite.config.mjs':'vite'
};
const folders={api:'api',components:'components',config:'config',database:'database',db:'database',
 dist:'dist',build:'dist',docs:'docs',documentation:'docs','.git':'git','.github':'github',
 images:'images',assets:'images',img:'images',lib:'lib',node_modules:'node',public:'public',
 scripts:'scripts',server:'server',src:'src',test:'test',tests:'test','__tests__':'test',
 audio:'audio',video:'video'};
export function fileIconName(name,directory=false){
 const lower=name.toLowerCase();
 if(directory)return folders[lower]?'folder-'+folders[lower]:null;
 if(names[lower])return names[lower];
 if(/^dockerfile(?:\.|$)/.test(lower))return 'docker';
 if(/^tsconfig\..*\.json$/.test(lower))return 'tsconfig';
 if(/^vite\.config\./.test(lower))return 'vite';
 if(/\.d\.ts$/.test(lower))return 'typescript-def';
 if(lower.endsWith('.lock'))return 'lock';
 return extensions[lower.split('.').pop()]||null;
}
export default function FileTypeIcon({name,directory=false,expanded=false,size=16}){
 const icon=fileIconName(name,directory),url=icon&&icons['./file-icons/'+icon+'.svg'];
 if(url)return <img className="file-type-icon" src={url} width={size} height={size} alt="" aria-hidden="true"/>;
 const F=directory?(expanded?FolderOpen:Folder):File;
 return <F className="file-type-icon" size={size} aria-hidden="true"/>;
}
