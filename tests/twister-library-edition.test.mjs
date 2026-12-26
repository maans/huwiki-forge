import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {assembleHtml,loadEdition} from '../assembler/assemble.mjs';
import {examples} from '../scripts/update-story-library.mjs';
import {checkShadowConflicts,listTitles} from '../assembler/compose.mjs';

const root=new URL('../',import.meta.url),origin='https://twister.test';
async function localFetch(location){
 const url=new URL(location);
 if(url.origin!==origin)return {ok:false,status:403};
 try{const source=await readFile(new URL('.'+url.pathname,root),'utf8');return {ok:true,status:200,json:async()=>JSON.parse(source)};}
 catch(error){return {ok:false,status:404};}
}
test('the direct library edition opens a full independent writing studio without installing example projects',async()=>{
 const {manifest,tiddlers}=await loadEdition(origin+'/editions/twister-library/manifest.json',localFetch);
 assert.equal(manifest.id,'twister-library');
 assert.equal(tiddlers.find(t=>t.title==='$:/DefaultTiddlers').text,'[[Twister · Bibliotek]]');
 assert.equal(tiddlers.filter(t=>t['forge-story-role']==='story').length,0);
 assert.equal(new Set(tiddlers.map(t=>t.title)).size,tiddlers.length);
 const installed=new Set(tiddlers.filter(t=>t['plugin-type']).map(t=>t.title));
 for(const p of tiddlers.filter(t=>t['plugin-type']))for(const dependency of listTitles(p.dependents))assert.ok(installed.has(dependency)||['$:/themes/tiddlywiki/vanilla','$:/themes/tiddlywiki/snowwhite'].includes(dependency));
 assert.doesNotThrow(()=>checkShadowConflicts(tiddlers,tiddlers.find(t=>t.title==='$:/theme').text));
 const plugin=tiddlers.find(t=>t.title==='$:/plugins/huwiki/story-studio'),shadows=JSON.parse(plugin.text).tiddlers;
 const parts=['story-studio','story-library','story-english'].map(id=>JSON.parse(tiddlers.find(t=>t.title==='$:/plugins/huwiki/'+id).text).tiddlers);
 const library=Object.assign({},...parts);
 assert.equal(Object.keys(library).length,parts.reduce((sum,part)=>sum+Object.keys(part).length,0),'story packages never overlap');
 assert.match(shadows['Twister · Bibliotek'].text,/library="yes"/);
 for(const [title,shadow] of Object.entries(library))if(title.includes('/library/examples/'))assert.doesNotMatch(shadow.text,/data:image\//,title+' links to published artwork');
 const catalogs=Object.keys(library).filter(title=>title.startsWith(plugin.title+'/library/catalog')).map(title=>JSON.parse(library[title].text));
 assert.equal(catalogs.length,3);
 const catalog={count:catalogs.reduce((sum,part)=>sum+part.count,0),entries:catalogs.flatMap(part=>part.entries)};
 assert.equal(new Set(catalog.entries.map(entry=>entry.id)).size,catalog.entries.length);
 assert.equal(catalog.entries.filter(row=>row.source==='ifdb').length,catalog.count);
 assert.equal(catalog.entries.filter(row=>row.source==='example'&&row.example).length,examples.filter(row=>row.example).length);
 const tw=createRequire(import.meta.url)('tiddlywiki').TiddlyWiki();tw.boot.argv=['--output','.'];
 await new Promise(resolve=>tw.boot.boot(resolve));
 const html=assembleHtml(await readFile(new URL('core/empty.html',root),'utf8'),tiddlers);
 const wiki=new tw.Wiki();wiki.addTiddlers(wiki.deserializeTiddlers('text/html',html));
 assert.equal(wiki.getTiddlerText('$:/DefaultTiddlers'),'[[Twister · Bibliotek]]');
 assert.equal(wiki.getTiddler(plugin.title).fields.text,plugin.text,'catalog and inert example payloads survive actual HTML serialization');
});
