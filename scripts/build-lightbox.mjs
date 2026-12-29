// node scripts/build-lightbox.mjs [--check]
import {readFile,writeFile,readdir} from 'node:fs/promises';
const root=new URL('../plugins/',import.meta.url),read=x=>readFile(new URL(x,root),'utf8'),check=process.argv.includes('--check');
const license=await read('lightbox/LICENSE'),languages=JSON.parse(await read('lightbox-forge/src/texts.json')),commit='261af1a';
async function save(name,plugin){
 const url=name+'/dist/plugin.json',next=JSON.stringify(plugin,null,2)+'\n';
 if(check){if(await read(url)!==next)throw Error(name+' is stale');}else await writeFile(new URL(url,root),next);
 console.log(plugin.title,plugin.version);
}
const keys=(payload,id)=>Object.keys(payload.tiddlers).filter(x=>x.startsWith(id+'/language/en-GB/')).map(x=>x.slice((id+'/language/en-GB/').length)).sort();
for(const name of ['lightbox','photo-gallery']){
 const {text,...meta}=JSON.parse(await read(name+'/src/upstream-plugin.json')),payload=JSON.parse(text);
 if(JSON.stringify(keys(payload,meta.title))!==JSON.stringify(Object.keys(languages[name]).sort()))throw Error('Danish texts do not match '+name);
 payload.tiddlers[meta.title+'/license']={title:meta.title+'/license',type:'text/plain',text:license};
 await save(name,{...meta,version:'5.5.0-prerelease+20261227.'+commit,author:'Saq Imtiaz',license:'BSD-3-Clause','core-version':'>=5.4.1',list:meta.list+' license',source:'https://saqimtiaz.github.io/sq-tw/temp/lightbox.html',text:JSON.stringify(payload)});
}
const id='$:/plugins/huwiki/lightbox',tiddlers={};
const add=t=>{if(tiddlers[t.title])throw Error('Duplicate '+t.title);tiddlers[t.title]=t;};
for(const file of (await readdir(new URL('lightbox-forge/src/',root))).filter(x=>x.endsWith('.js')).sort()){
 const text=await read('lightbox-forge/src/'+file),field=k=>new RegExp('^'+k+': (.+)$','m').exec(text)[1].trim();
 add({title:field('title'),type:field('type'),'module-type':field('module-type'),text});
}
for(const t of JSON.parse(await read('lightbox-forge/src/tiddlers.json')))add(t);
for(const [name,texts] of Object.entries(languages))for(const [key,text] of Object.entries(texts))add({title:'$:/plugins/tiddlywiki/'+name+'/language/da-DK/'+key,text});
await save('lightbox-forge',{title:id,name:'Lightbox: Forge',description:'Click images to enlarge them; Danish texts; Google Drive previews',author:'HUWiki',version:'0.1.0','core-version':'>=5.4.1','plugin-type':'plugin',type:'application/json',dependents:'$:/plugins/tiddlywiki/lightbox $:/plugins/tiddlywiki/photo-gallery',list:'readme',stability:'STABILITY_1_EXPERIMENTAL',license:'MIT',text:JSON.stringify({tiddlers})});
