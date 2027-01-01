// node scripts/build-animus-pack.mjs [--check]
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const root=new URL('../plugins/animus-pack/',import.meta.url),tiddlers=JSON.parse(await readFile(new URL('src/tiddlers.json',root),'utf8'));
for(const f of ['pack.js','startup.js','filters.js']){
 const text=await readFile(new URL('src/'+f,root),'utf8'),head=/^\/\*\\\n([\s\S]*?)\n\n|^\/\*\\\n([\s\S]*?)\n\\\*\//.exec(text),get=k=>new RegExp('^'+k+': (.*)$','m').exec(text)[1];
 if(!head)throw Error('No header in '+f);
 tiddlers.push({title:get('title'),type:get('type'),'module-type':get('module-type'),text});
}
const plugin={title:'$:/plugins/huwiki/animus-pack',name:'AniMus-pakker',description:'Large AniMus animations in one file beside the wiki · Dansk / English',author:'HUWiki Forge',version:'0.1.0','core-version':'>=5.4.1','plugin-type':'plugin','plugin-priority':'10',type:'application/json',list:'readme',dependents:'$:/plugins/huwiki/musical',stability:'STABILITY_1_EXPERIMENTAL',text:JSON.stringify({tiddlers:Object.fromEntries(tiddlers.map(t=>[t.title,t]))})};
const out=new URL('dist/plugin.json',root),next=JSON.stringify(plugin,null,2)+'\n';
if(process.argv.includes('--check')){if(await readFile(out,'utf8')!==next)throw Error('animus-pack is stale');}
else{await mkdir(new URL('dist/',root),{recursive:true});await writeFile(out,next);}
console.log(plugin.title,plugin.version,tiddlers.length);
