import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const require=createRequire(import.meta.url),base='$:/plugins/huwiki/story-studio/',modules={};
const plain=value=>JSON.parse(JSON.stringify(value));
for(const name of ['model','library']){
 const exports={};
 vm.runInNewContext(await readFile(new URL('../plugins/story-studio/src/'+name+'.js',import.meta.url),'utf8'),{
  exports,require:title=>{const key=title.split('/').at(-1).replace(/\.js$/,'');assert.ok(modules[key],title);return modules[key];}
 },{filename:name+'.js'});
 modules[name]=exports;
}
const {library,model}=modules;
const tw=require('tiddlywiki').TiddlyWiki();tw.boot.argv=['--output','.'];
await new Promise(resolve=>tw.boot.boot(resolve));
function wiki(rows=[]){const value=new tw.Wiki();value.addTiddlers(rows);return value;}
function entry(id,title,extras={}){
 return {id:'ifdb:'+id,title,author:'An author',url:'https://ifdb.org/viewgame?id='+id,source:'ifdb',system:'Twine',published:'2025',...extras};
}
function catalog(entries){return {title:library.CATALOG_TITLE,type:'application/json',text:JSON.stringify({schema:library.CATALOG_SCHEMA,updated:'2026-12-01',source:{name:'IFDB',url:'https://ifdb.org/',query:'system:Twine'},entries})};}

test('catalog reading preserves factual fields, drops arbitrary payloads, and validates source links',()=>{
 const row=entry('abc123','The <button> is only text',{author:'Zoë & Jo',rating:4.2,ratingCount:19,minutes:30,ignored:{script:'run()'}});
 const value=library.readCatalog(wiki([catalog([row])]));
 assert.equal(value.updated,'2026-12-01');assert.equal(value.entries[0].title,row.title);
 assert.equal(value.entries[0].rating,4.2);assert.equal(value.entries[0].minutes,30);
 assert.equal('ignored' in value.entries[0],false);
 assert.equal(library.readCatalog(wiki()).entries.length,0);
 for(const url of ['javascript:alert(1)','data:text/html,hi','//example.org/file','https://user:password@example.org/','https://example.org\\@evil.invalid/','https://example.org/\nscript']){
  assert.equal(library.safeUrl(url),'',url);
  assert.throws(()=>library.normalizeEntry({...row,url}),/source link/);
 }
 assert.equal(library.safeUrl('https://example.org/a?x=1&y=two#scene'),'https://example.org/a?x=1&y=two#scene');
 assert.equal(library.safeUrl('http://[::1]:8080/story.html'),'http://[::1]:8080/story.html');
});

test('malformed catalogs cannot silently replace the searchable collection',()=>{
 const a=entry('a','A');
 assert.throws(()=>library.readCatalog(wiki([catalog([a,a])])),/Duplicate/);
 assert.throws(()=>library.readCatalog(wiki([{title:library.CATALOG_TITLE,text:'{"schema":"other","entries":[]}'}])),/Unsupported/);
 assert.throws(()=>library.normalizeEntry({...a,id:'example:a'}),/does not match/);
 assert.throws(()=>library.normalizeEntry({...a,id:'__proto__'}),/entry ID/);
});

test('search combines accent-insensitive terms, source and saved filters without mutating input',()=>{
 const rows=[entry('z','Øens gåde',{author:'Zoë Ægir'}),entry('a','Another',{author:'Someone else'}),
  {id:'example:couloirs',title:'Histoire de couloirs',author:'lightlogic',url:'https://example.org/couloirs',source:'example',system:'SugarCube',language:'fr',license:'CC0'}];
 const before=JSON.stringify(rows);
 assert.deepEqual(plain(library.search(rows,{query:'oens zoe aeGir'}).entries.map(x=>x.id)),['ifdb:z']);
 assert.equal(library.search(rows,{query:'CC0 FR',source:'example'}).total,1);
 assert.equal(library.search(rows,{query:'couloirs',source:'ifdb'}).total,0);
 assert.deepEqual(plain(library.search(rows,{savedOnly:true},new Set(['ifdb:z'])).entries.map(x=>x.id)),['ifdb:z']);
 assert.deepEqual(plain(library.search(rows,{savedOnly:true},['ifdb:a']).entries.map(x=>x.id)),['ifdb:a']);
 assert.equal(library.search(rows,{savedOnly:true},[]).total,0);
 assert.equal(JSON.stringify(rows),before);
});

test('search sorting and pagination stay deterministic, bounded, and useful for empty results',()=>{
 const rows=[entry('b','Same',{author:'B',published:'2026-01-02',rating:4,ratingCount:3}),
  entry('a','Same',{author:'A',published:'2026',rating:4,ratingCount:8}),
  entry('c','Earlier',{published:'2020',rating:null,ratingCount:0}),
  entry('d','Unknown',{published:'not a date',rating:2,ratingCount:200})];
 assert.deepEqual(plain(library.search(rows,{sort:'title'}).entries.map(x=>x.id)),['ifdb:c','ifdb:a','ifdb:b','ifdb:d']);
 assert.deepEqual(plain(library.search(rows,{sort:'year'}).entries.map(x=>x.id)),['ifdb:b','ifdb:a','ifdb:c','ifdb:d']);
 assert.deepEqual(plain(library.search(rows,{sort:'rating'}).entries.map(x=>x.id)),['ifdb:a','ifdb:b','ifdb:d','ifdb:c']);
 const last=library.search(rows,{page:99,pageSize:3});assert.equal(last.page,2);assert.equal(last.pages,2);assert.equal(last.entries.length,1);
 const empty=library.search(rows,{query:'missing',page:-1,pageSize:0});
 assert.deepEqual(plain(empty),{entries:[],total:0,page:1,pages:1});
 const zeroFraction=library.search(rows,{page:0.1,pageSize:0.1});
 assert.ok(zeroFraction.page>=1);assert.ok(zeroFraction.pages>=1);
});

test('bookmarks survive a real TiddlyWiki HTML save and retain user fields on metadata refresh',()=>{
 const store=wiki();
 for(const title of ['$:/core','$:/boot/boot.js','$:/boot/bootprefix.js']){
  const row=tw.wiki.getTiddler(title);if(row)store.addTiddler(row);
 }
 store.readPluginInfo();store.registerPluginTiddlers('plugin');store.unpackPluginTiddlers();
 const row=entry('abc123','A saved story'),title=library.saveEntry(store,row);
 assert.equal(library.isSaved(store,row.id),true);assert.ok(title.startsWith('$:/data/'));
 const saved=store.getTiddler(title);
 store.addTiddler(new tw.Tiddler(saved,{tags:[...saved.fields.tags,'Personal'],myNote:'Keep this note'}));
 library.saveEntry(store,{...row,author:'Updated author'});
 assert.equal(store.getTiddler(title).fields.myNote,'Keep this note');
 assert.ok(store.getTiddler(title).fields.tags.includes('Personal'));
 const html=store.renderTiddler('text/plain','$:/core/save/all');
 const restored=wiki(store.deserializeTiddlers('text/html',html));
 assert.equal(library.isSaved(restored,row.id),true);
 assert.equal(library.listSaved(restored)[0].author,'Updated author');
 assert.equal(library.removeEntry(restored,row.id),true);assert.equal(library.isSaved(restored,row.id),false);
 assert.equal(library.removeEntry(restored,row.id),false);
 assert.equal(library.isSaved(store,row.id),true,'removing a restored bookmark does not alter its source wiki');
});

test('bookmark writes and removal cannot overwrite unrelated or damaged tiddlers',()=>{
 const row=entry('abc123','A saved story'),title=library.savedTitle(row.id);
 for(const occupied of [
  {title,text:'Someone else owns this title',type:'text/plain'},
  {title,type:'application/json','forge-story-library':'bookmark','forge-library-id':row.id,text:'broken'},
  {title,type:'application/json','forge-story-library':'bookmark','forge-library-id':'ifdb:other',text:JSON.stringify({schema:library.BOOKMARK_SCHEMA,entry:row})}
 ]){
  const store=wiki([occupied]),before=JSON.stringify(store.getTiddler(title).fields);
  assert.equal(library.isSaved(store,row.id),false);assert.equal(library.listSaved(store).length,0);
  assert.throws(()=>library.saveEntry(store,row),/unrelated or damaged/);
  assert.throws(()=>library.removeEntry(store,row.id),/unrelated or damaged/);
  assert.equal(JSON.stringify(store.getTiddler(title).fields),before);
 }
});

for(const [id,edition] of [['quack','twister-quack'],['couloirs','twister-couloirs']]){
 test('the '+id+' library example preserves the actual imported story and runtime without installing source rows',async()=>{
  const raw=await readFile(new URL('../editions/'+edition+'/tiddlers/story.json',import.meta.url),'utf8');
  const rows=JSON.parse(raw),store=wiki([{title:base+'library/examples/'+id,type:'application/json',text:raw}]);
  const titlesBefore=store.allTitles();
  const source=model.fromWiki(wiki(rows),rows[0].title);
  const imported=library.exampleProject(store,id);
  assert.deepEqual(plain(imported),plain(source));
  assert.equal(imported.metadata.htmlTemplate,source.metadata.htmlTemplate);
  assert.deepEqual(plain(imported.metadata.example),plain(source.metadata.example));
  assert.deepEqual(store.allTitles(),titlesBefore,'the source rows remain in their inert package');
  imported.passages[0].text='An edit to the detached copy';
  assert.equal(library.exampleProject(store,'example:'+id).passages[0].text,source.passages[0].text);
 });
}

test('example loading rejects missing, ambiguous or path-traversing sources',()=>{
 assert.throws(()=>library.exampleProject(wiki(),'../quack'),/example ID/);
 assert.throws(()=>library.exampleProject(wiki(),'quack'),/not included/);
 const project=model.newProject('One','en'),rows=plain(model.toTiddlers(project));
 const malformed=[rows[0],rows[0]];
 assert.throws(()=>library.exampleProject(wiki([{title:base+'library/examples/quack',text:JSON.stringify(malformed)}]),'quack'),/duplicate example/);
 const other=plain(model.toTiddlers(model.newProject('Two','en')));
 assert.throws(()=>library.exampleProject(wiki([{title:base+'library/examples/quack',text:JSON.stringify([...rows,...other])}]),'quack'),/exactly one story/);
});
