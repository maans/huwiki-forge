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
 assert.deepEqual(installed,['$:/plugins/flibbles/vis-network','$:/plugins/huwiki/site-publisher',base]);
 const light=JSON.parse(tiddlers.find(t=>t.title===base).text).tiddlers;
 const full=JSON.parse(JSON.parse(await readFile(new URL('plugins/story-studio/dist/plugin.json',root),'utf8')).text).tiddlers;
 const stories=Object.keys(light).filter(title=>title.includes('/library/examples/'));
 assert.equal(stories.length,14);
 assert.ok(stories.every(title=>/\/(?:dilemma|filosofi)-/.test(title)&&!title.endsWith('-en')));
 const catalog=JSON.parse(light[base+'/library/catalog'].text);
 assert.equal(catalog.entries.length,14);assert.ok(catalog.entries.every(entry=>entry.language==='da'));
 for(const [title,tiddler] of Object.entries(full))if(!title.startsWith(base+'/library/'))assert.deepEqual(light[title],tiddler,title+' is identical to the full edition');
 assert.equal(full[base+'/library/scope'],undefined);
 const html=assembleHtml(await readFile(new URL('core/empty.html',root),'utf8'),tiddlers);
 assert.ok(Buffer.byteLength(html)<5_000_000,'the light edition must stay under 5 MB');
});
