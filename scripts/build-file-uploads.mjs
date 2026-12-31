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
upstream.push({title:info.title+'/license',type:'text/plain',text:await read('file-uploads/LICENSE')});
await save('file-uploads',{...info,type:'application/json','plugin-type':'plugin','plugin-priority':'0',version:'0.1.8+20221210.0490adb',license:'BSD-3-Clause',list:info.list+' license',source:'https://github.com/saqimtiaz/tw5-file-uploads',stability:'STABILITY_1_EXPERIMENTAL'},upstream);
const own=JSON.parse(await read('file-uploads-forge/src/tiddlers.json'));
for(const f of await files('file-uploads-forge/src/'))own.push(parse(f,await read('file-uploads-forge/src/'+f)));
// The same players as in Lightbox: Forge, so that this plugin works alone
own.push(parse('media.js',(await read('lightbox-forge/src/media.js')).replaceAll('huwiki/lightbox/','huwiki/file-uploads/').replace("'huwiki-lightbox-media'","'huwiki-file-uploads-media'")));
await save('file-uploads-forge',{title:'$:/plugins/huwiki/file-uploads',name:'File Uploads: Forge',description:'Store files next to the wiki, on GitHub or on Google Drive; safeguards and Danish texts',author:'HUWiki',version:'0.2.0','core-version':'>=5.4.1','plugin-type':'plugin','plugin-priority':'10',type:'application/json',dependents:'$:/plugins/commons/file-uploads',list:'readme',stability:'STABILITY_1_EXPERIMENTAL',license:'MIT'},own);
