import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assembleHtml} from '../assembler/assemble.mjs';
import {loadChoices,composeWiki} from '../assembler/compose.mjs';

const root=new URL('../',import.meta.url),origin='https://twister.test',base='$:/plugins/huwiki/story-studio';
async function localFetch(location){
 const url=new URL(location);
 try{const source=await readFile(new URL('.'+url.pathname,root),'utf8');return {ok:true,status:200,json:async()=>JSON.parse(source)};}
 catch(error){return {ok:false,status:404};}
}
test('the light Twister stays small and keeps the Danish classroom stories and complete writing tools',async()=>{
 const choices=await loadChoices(origin+'/assembler/',localFetch);
 const {tiddlers}=await composeWiki({choices,editionId:'twister-let',language:'en-GB'},localFetch);
 assert.equal(tiddlers.find(t=>t.title==='$:/language').text,'$:/languages/da-DK');
 const installed=tiddlers.filter(t=>t['plugin-type']==='plugin').map(t=>t.title).sort();
 assert.deepEqual(installed,['$:/plugins/flibbles/vis-network','$:/plugins/huwiki/packages','$:/plugins/huwiki/site-publisher',base]);
 const light=JSON.parse(tiddlers.find(t=>t.title===base).text).tiddlers;
 const stories=Object.keys(light).filter(title=>title.includes('/library/examples/'));
 assert.equal(stories.length,14);
 assert.ok(stories.every(title=>/\/(?:dilemma|filosofi)-/.test(title)&&!title.endsWith('-en')));
 const catalog=JSON.parse(light[base+'/library/catalog'].text);
 assert.equal(catalog.entries.length,14);assert.ok(catalog.entries.every(entry=>entry.language==='da'));
 const html=assembleHtml(await readFile(new URL('core/empty.html',root),'utf8'),tiddlers);
 assert.ok(Buffer.byteLength(html)<5_000_000,'the light edition must stay under 5 MB');
});

test('the Add page names real library packages and their size including what they need',async()=>{
 const registry=JSON.parse(await readFile(new URL('library/plugins/registry.json',root),'utf8')).items;
 const rows=new Map(registry.map(item=>[item.fields.title,item]));
 const pages=JSON.parse(await readFile(new URL('editions/twister-let/tiddlers/tilfoej.json',root),'utf8'));
 for(const page of pages){
  const cards=[...page.text.matchAll(/<\$forge\.pakke titel="([^"]+)" navn="[^"]+" fylder="([\d,.]+) MB"/g)];
  assert.equal(cards.length,5);
  for(const [,title,shown] of cards){
   const wanted=new Set();
   (function visit(name){if(wanted.has(name)||(name!==title&&name===base))return;assert.ok(rows.has(name),name);wanted.add(name);for(const next of (rows.get(name).fields.dependents||'').split(' ').filter(Boolean))visit(next);})(title);
   let bytes=0;for(const name of wanted)bytes+=(await readFile(new URL(rows.get(name).path,new URL('library/plugins/',root)))).length;
   assert.ok(Math.abs(bytes/1e6-Number(shown.replace(',','.')))<0.11,title+' is '+bytes/1e6+' MB');
  }
 }
});
