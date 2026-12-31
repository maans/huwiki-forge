// node scripts/build-file-uploads.mjs [--check]
import {readFile,writeFile,readdir} from 'node:fs/promises';
const root=new URL('../plugins/',import.meta.url),read=x=>readFile(new URL(x,root),'utf8'),check=process.argv.includes('--check');
const fields=text=>Object.fromEntries(text.split(/\r?\n/).filter(x=>x.includes(':')).map(x=>[x.slice(0,x.indexOf(':')).trim(),x.slice(x.indexOf(':')+1).trim()]));
// The same reading of .tid and .js files as TiddlyWiki's own
function parse(name,text){
 if(name.endsWith('.js')){const {title,type,...rest}=fields(/^\/\*\\(?:\r?\n)((?:^[^\r\n]*(?:\r?\n))+?)(^\\\*\/$(?:\r?\n)?)/m.exec(text)[1]);return {title,type,'module-type':rest['module-type'],text};}
 const at=/\r?\n\r?\n/.exec(text);return {...fields(text.slice(0,at.index)),text:text.slice(at.index+at[0].length)};
}
async function files(dir){return (await readdir(new URL(dir,root),{recursive:true})).filter(x=>/\.(tid|js)$/.test(x)).sort();}
async function save(name,plugin,tiddlers){
 plugin={...plugin,text:JSON.stringify({tiddlers:Object.fromEntries(tiddlers.map(t=>[t.title,t]))})};
 if(Object.keys(JSON.parse(plugin.text).tiddlers).length!==tiddlers.length)throw Error('Duplicate title in '+name);
 const url=name+'/dist/plugin.json',next=JSON.stringify(plugin,null,2)+'\n';
 if(check){if(await read(url)!==next)throw Error(name+' is stale');}else await writeFile(new URL(url,root),next);
 console.log(plugin.title,plugin.version);
}
const info=JSON.parse(await read('file-uploads/src/plugin.info')),upstream=[];
for(const f of await files('file-uploads/src/'))upstream.push(parse(f,await read('file-uploads/src/'+f)));
upstream.push({title:'$:/plugins/huwiki/file-uploads/license',type:'text/plain',text:await read('file-uploads/LICENSE')});
const own=JSON.parse(await read('file-uploads-forge/src/tiddlers.json'));
for(const f of await files('file-uploads-forge/src/'))own.push(parse(f,await read('file-uploads-forge/src/'+f)));
// The same players as in Lightbox: Forge, so that this plugin works alone
own.push(parse('media.js',(await read('lightbox-forge/src/media.js')).replaceAll('huwiki/lightbox/','huwiki/file-uploads/').replace("'huwiki-lightbox-media'","'huwiki-file-uploads-media'")));
// One plugin: Saq Imtiaz's upload handler, unchanged, with Forge's own version of his texts
const titles=new Set(own.map(t=>t.title));
for(const t of upstream)if(!titles.has(t.title))own.push(t);
await save('file-uploads-forge',{title:'$:/plugins/huwiki/file-uploads',name:'File Uploads',description:'Store files in the wiki\'s folder, on GitHub or on Google Drive instead of inside the wiki',author:'Saq Imtiaz, HUWiki',version:'0.3.2','core-version':'>=5.4.1','plugin-type':'plugin','plugin-priority':'10',type:'application/json',list:'readme settings license',stability:'STABILITY_1_EXPERIMENTAL',license:'BSD-3-Clause AND MIT',source:'https://github.com/saqimtiaz/tw5-file-uploads'},own);
