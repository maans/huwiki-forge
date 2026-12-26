import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),base='$:/plugins/huwiki/packages/';
const read=name=>readFile(path.join(root,'plugins/packages/src',name),'utf8');
const rows=[
 {title:base+'packages.js',type:'application/javascript','module-type':'startup',text:await read('packages.js')},
 {title:base+'package',type:'text/vnd.tiddlywiki',tags:'$:/tags/Global',text:await read('package.tid')},
 {title:base+'styles',type:'text/css',tags:'$:/tags/Stylesheet',text:await read('styles.css')}
];
const plugin=JSON.stringify({title:base.slice(0,-1),name:'Forge · Pakker',description:'Try, add and remove Forge packages from an ordinary page in the wiki.',version:'0.1.0',author:'TiddlyWiki Forge',license:'MIT','plugin-type':'plugin',type:'application/json','core-version':'>=5.4.1',text:JSON.stringify({tiddlers:Object.fromEntries(rows.map(t=>[t.title,t]))})},null,2)+'\n';
const dest=path.join(root,'plugins/packages/dist/plugin.json');
if(process.argv.includes('--check')){if(await readFile(dest,'utf8')!==plugin)throw Error('Stale package: packages');}
else{await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,plugin);}
console.log('Forge packages page 0.1.0');
