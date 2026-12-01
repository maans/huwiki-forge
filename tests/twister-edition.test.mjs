import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {assembleHtml,loadEdition,CORE_LIBRARY_MARKER} from '../assembler/assemble.mjs';
import {loadChoices,composeWiki,reconcilePackageSelection,checkShadowConflicts,listTitles} from '../assembler/compose.mjs';

const root=new URL('../',import.meta.url),origin='https://twister.test',cache=new Map();
async function localFetch(location){
 const url=new URL(location);
 if(url.origin!==origin)return {ok:false,status:403};
 const key=url.pathname;
 if(!cache.has(key))cache.set(key,readFile(new URL('.'+key,root),'utf8'));
 try{const source=await cache.get(key);return {ok:true,status:200,json:async()=>JSON.parse(source),text:async()=>source};}
 catch(error){return {ok:false,status:error.code==='ENOENT'?404:500};}
}
const choices=await loadChoices(origin+'/assembler/',localFetch);
const title=id=>'$:/plugins/huwiki/'+id;
const seed=JSON.parse(await readFile(new URL('editions/twister/tiddlers/seed.json',root),'utf8'));
const examples=choices.content.find(item=>item.id==='twister-examples');

function nativeModules(tiddlers){
 const all=new Map(tiddlers.map(t=>[t.title,t]));
 for(const p of tiddlers.filter(t=>t['plugin-type'])){
  for(const [key,value] of Object.entries(JSON.parse(p.text).tiddlers))if(!all.has(key))all.set(key,{title:key,...value});
 }
 const wiki={getTiddler:key=>all.has(key)?{fields:all.get(key)}:undefined,getTiddlerText:(key,fallback='')=>all.get(key)?.text??fallback,
  each:fn=>all.forEach((value,key)=>fn({fields:value},key))};
 const loaded=new Map();
 function requireModule(key){
  if(loaded.has(key))return loaded.get(key);
  const tiddler=all.get(key);assert.ok(tiddler,key+' is bundled');
  const exports={};loaded.set(key,exports);
  vm.runInNewContext(tiddler.text,{exports,require:requireModule,console},{filename:key});
  return exports;
 }
 return {wiki,require:requireModule};
}
function moduleOf(loader,name){return loader.require('$:/plugins/huwiki/story-studio/'+name+'.js');}

test('Twister examples are an optional exact-size bilingual collection in the lightweight material index',async()=>{
 assert.ok(examples);
 assert.deepEqual(examples.defaultEditions,['twister']);
 assert.deepEqual(examples.requires,[title('story-studio'),title('slideshow'),title('musical')]);
 assert.equal(seed.length,26);
 assert.deepEqual(examples.titles,seed.map(t=>t.title));
 assert.equal(new Set(examples.titles).size,examples.titles.length);
 assert.ok(examples.label_da&&examples.label_en);
 assert.ok((await readFile(new URL('catalog/materials.json',root),'utf8')).length<12000);
});

test('actual Twister manifest composes and assembles into an editable, dependency-complete wiki',async()=>{
 const loaded=await loadEdition(origin+'/editions/twister/manifest.json',localFetch);
 assert.equal(loaded.manifest.id,'twister');assert.equal(loaded.manifest.coreVersion,'5.4.1');
 const result=await composeWiki({choices,editionId:'twister',language:'da-DK'},localFetch),data=result.tiddlers;
 const installed=new Set(data.filter(t=>t['plugin-type']).map(t=>t.title));
 assert.equal(new Set(data.map(t=>t.title)).size,data.length);
 for(const t of data)for(const value of Object.values(t))assert.equal(typeof value,'string',t.title+' fields remain strings');
 for(const p of data.filter(t=>t['plugin-type'])){
  for(const dependency of listTitles(p.dependents))assert.ok(installed.has(dependency)||['$:/themes/tiddlywiki/vanilla','$:/themes/tiddlywiki/snowwhite'].includes(dependency),p.title+' → '+dependency);
 }
 for(const id of ['story-studio','story-formats','slideshow','musical'])assert.ok(installed.has(title(id)));
 assert.ok(installed.has('$:/plugins/flibbles/vis-network'));
 assert.equal(data.find(t=>t.title==='$:/language').text,'$:/languages/da-DK');
 assert.doesNotThrow(()=>checkShadowConflicts(data,data.find(t=>t.title==='$:/theme').text));
 const core=await readFile(new URL('core/empty.html',root),'utf8'),html=assembleHtml(core,data);
 const storeStart=html.indexOf('<!-- HUWiki Forge Edition -->');
 assert.ok(storeStart>=0&&storeStart<html.indexOf(CORE_LIBRARY_MARKER),'edition data is available before TiddlyWiki boots');
 assert.ok(html.includes('Twister · Historieværksted'));
 const loader=nativeModules(data),model=moduleOf(loader,'model'),stories=model.listStories(loader.wiki);
 assert.equal(stories.length,2);
 const projects=stories.map(row=>model.fromWiki(loader.wiki,row.title));
 assert.deepEqual(new Set(projects.map(p=>p.language)),new Set(['da','en']));
 for(const p of projects){
  assert.equal(p.passages.length,6);
  assert.deepEqual(Array.from(model.validate(p).filter(issue=>issue.level==='error')),[]);
  assert.deepEqual(new Set(p.passages.filter(s=>s.source).map(s=>s.source.type)),new Set(['slideshow','animus']));
  for(const scene of p.passages.filter(s=>s.source))assert.ok(data.some(t=>t.title===scene.source.title),scene.source.title+' exists');
 }
});

test('new Twister plugin coexists without shadow-title collisions or original-namespace startup modules',async()=>{
 const {tiddlers}=await composeWiki({choices,editionId:'twister'},localFetch);
 const studio=tiddlers.find(t=>t.title===title('story-studio')),shadows=JSON.parse(studio.text).tiddlers;
 const owned=new Set(Object.keys(shadows));
 for(const p of tiddlers.filter(t=>t['plugin-type']&&t.title!==studio.title)){
  for(const existing of Object.keys(JSON.parse(p.text).tiddlers))assert.ok(!owned.has(existing),'New Twister plugin must not override '+existing+' from '+p.title);
 }
 for(const [key,t] of Object.entries(shadows)){
  if(t['module-type'])assert.ok(key.startsWith(studio.title+'/'),key+' must remain in the Twister plugin namespace');
 }
 const adapter=shadows[studio.title+'/site-adapter.js'];
 assert.ok(adapter,'the media adapter is privately namespaced');
 assert.equal(adapter['module-type'],'library','the adapter does not register original startup handlers');
});

test('deselecting example stories removes exactly their tiddlers and preserves the writing studio',async()=>{
 const result=await composeWiki({choices,editionId:'twister',excludedContentIds:['twister-examples'],language:'en-GB'},localFetch);
 const names=new Set(result.tiddlers.map(t=>t.title));
 for(const name of examples.titles)assert.ok(!names.has(name),name+' is optional');
 assert.ok(names.has(title('story-studio')));assert.ok(names.has(title('slideshow')));assert.ok(names.has(title('musical')));
 assert.equal(result.tiddlers.find(t=>t.title==='$:/DefaultTiddlers').text,'[[Twister · Historieværksted]]');
 assert.equal(result.tiddlers.find(t=>t.title==='$:/language').text,'$:/languages/en-GB');
 const loader=nativeModules(result.tiddlers),model=moduleOf(loader,'model');
 assert.equal(model.listStories(loader.wiki).length,0,'the studio opens without bundled author projects');
});

test('deselecting media tools removes their examples while native writing and publication still work',async()=>{
 const full=await composeWiki({choices,editionId:'twister'},localFetch);
 const bundled=new Set(full.tiddlers.filter(t=>t['plugin-type']==='plugin').map(t=>t.title));
 let selected=new Set([...bundled,'twister-examples']);
 for(const id of ['pasteup','cutout','abc','story-formats'])selected=reconcilePackageSelection(selected,title(id),false,choices.packages,choices.content).selected;
 assert.ok(!selected.has('twister-examples'),'examples follow their declared media dependencies');
 assert.ok(selected.has(title('story-studio')),'the independent native story tool stays selected');
 const result=await composeWiki({choices,editionId:'twister',excludedPackageTitles:[...bundled].filter(p=>!selected.has(p)),excludedContentIds:['twister-examples'],language:'da-DK'},localFetch);
 const installed=new Set(result.tiddlers.map(t=>t.title));
 for(const id of ['slideshow','pasteup','musical','cutout','abc','story-formats'])assert.ok(!installed.has(title(id)),id+' is not silently reinstalled');
 assert.ok(installed.has(title('story-studio')));assert.ok(installed.has('$:/plugins/flibbles/vis-network'));
 for(const name of examples.titles)assert.ok(!installed.has(name));
 assert.doesNotThrow(()=>checkShadowConflicts(result.tiddlers,result.tiddlers.find(t=>t.title==='$:/theme').text));
 const loader=nativeModules(result.tiddlers),model=moduleOf(loader,'model'),publisher=moduleOf(loader,'publisher'),reader=moduleOf(loader,'reader');
 const p=model.newProject('Min selvstændige fortælling','da'),end=model.newPassage('Hjemme');
 end.ending=true;end.text='Du fandt hjem.';p.passages.push(end);p.passages[0].text='Vælg vejen.';
 p.passages[0].choices=[{id:'home',label:'Gå hjem',target:end.id,condition:null,effects:[]}];
 const html=publisher.publish(p,loader.wiki);
 assert.match(html,/id="forge-story-data"/);assert.ok(html.includes('Min selvstændige fortælling'));
 const session=reader.createSession(p);session.choose('home');assert.equal(session.scene().name,'Hjemme');
});

test('selecting the example collection in a custom wiki adds its actual transitive dependencies',async()=>{
 const enabled=reconcilePackageSelection(new Set(),'twister-examples',true,choices.packages,choices.content).selected;
 for(const id of ['story-studio','site-publisher','slideshow','pasteup','musical','cutout','abc'])assert.ok(enabled.has(title(id)),id+' is selected');
 assert.ok(enabled.has('$:/plugins/flibbles/vis-network'));
 const {tiddlers}=await composeWiki({choices,contentIds:['twister-examples'],language:'en-GB'},localFetch);
 const installed=new Set(tiddlers.map(t=>t.title));
 for(const name of examples.titles)assert.ok(installed.has(name));
 for(const dependency of enabled)if(dependency!=='twister-examples')assert.ok(installed.has(dependency));
 assert.ok(!installed.has(title('story-formats')),'native example stories do not require Twine runtimes');
});
