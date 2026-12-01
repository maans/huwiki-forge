import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const require=createRequire(import.meta.url),base='$:/plugins/huwiki/story-studio/';
const plain=value=>JSON.parse(JSON.stringify(value));
const tw=require('tiddlywiki').TiddlyWiki();tw.boot.argv=['--output','.'];
await new Promise(resolve=>tw.boot.boot(resolve));
const sources=Object.fromEntries(await Promise.all(['model','interop','reader','publisher','preview','library','library-ui','editor'].map(async name=>[base+name+'.js',await readFile(new URL('../plugins/story-studio/src/'+name+'.js',import.meta.url),'utf8')])));
const fullCatalog=JSON.parse(await readFile(new URL('../plugins/story-studio/data/library-catalog.json',import.meta.url),'utf8'));
const examples=Object.fromEntries(await Promise.all([['quack','twister-quack'],['couloirs','twister-couloirs']].map(async([id,edition])=>[id,await readFile(new URL('../editions/'+edition+'/tiddlers/story.json',import.meta.url),'utf8')])));
const exampleEntries=fullCatalog.entries.filter(x=>x.source==='example');
const ifdbEntry={id:'ifdb:librarytestone',title:'The Test Door',author:'Zoë Author',source:'ifdb',url:'https://ifdb.org/viewgame?id=librarytestone',system:'Twine',published:'2025'};
const testEntries=[...exampleEntries,ifdbEntry,{...ifdbEntry,id:'ifdb:librarytesttwo',title:'A Second Door',url:'https://ifdb.org/viewgame?id=librarytesttwo'}];
const twee=':: StoryTitle\nAn imported door\n\n:: StoryData\n{"ifid":"00000000-0000-4000-8000-000000000001","format":"SugarCube","format-version":"2.37.3","start":"Start"}\n\n:: Start\nA door. [[Leave->End]]\n\n:: End\nThe end.';
let JSDOM;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM}=require(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to run the real story-library UI checks'};

function fixture(options={}){
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://twister.test/'}),document=dom.window.document;
 const wiki=new tw.Wiki();
 for(const title of ['$:/core','$:/boot/boot.js','$:/boot/bootprefix.js']){
  const row=tw.wiki.getTiddler(title);if(row)wiki.addTiddler(row);
 }
 wiki.readPluginInfo();wiki.registerPluginTiddlers('plugin');wiki.unpackPluginTiddlers();
 wiki.addTiddler({title:'$:/language',text:options.da?'$:/languages/da-DK':'$:/languages/en-GB'});
 wiki.addTiddler({title:base+'library/catalog',type:'application/json',text:JSON.stringify({...fullCatalog,entries:options.entries||testEntries})});
 for(const [id,text] of Object.entries(examples))wiki.addTiddler({title:base+'library/examples/'+id,type:'application/json',text});
 wiki.addTiddlers(options.rows||[]);
 if(options.fetch)dom.window.fetch=options.fetch;
 const host=Object.assign(Object.create(tw),{wiki,browser:true,platform:{...tw.platform,isMac:true}}),modules=new Map();
 function load(title){
  if(title.startsWith('$:/core/')&&title!=='$:/core/modules/keyboard.js')return tw.modules.execute(title);
  if(modules.has(title))return modules.get(title);
  const source=sources[title]??wiki.getTiddlerText(title);assert.equal(typeof source,'string',title);
  const exports={};modules.set(title,exports);
  vm.runInNewContext(source,{exports,require:load,$tw:host,window:dom.window,document,console,setTimeout,clearTimeout,crypto:dom.window.crypto,TextDecoder},{filename:title});
  return exports;
 }
 const Widget=load('$:/core/modules/widgets/widget.js').widget;
 host.rootWidget=new Widget({type:'widget',children:[]},{wiki,document});
 host.keyboardManager=new (load('$:/core/modules/keyboard.js').KeyboardManager)();
 const model=load(base+'model.js'),library=load(base+'library.js'),interop=load(base+'interop.js');
 let project;
 if(!options.empty){project=model.newProject('Author draft','en');project.passages[0].text='The original draft.';model.saveProject(wiki,project);}
 const Editor=load(base+'editor.js')['forge-story-studio'];
 const attributes=options.startLibrary?{library:{type:'string',value:'yes'}}:{};
 const editor=new Editor({type:'forge-story-studio',attributes},{wiki,document,parentWidget:host.rootWidget});
 editor.render(document.body,null);
 const originalTitle=project?model.storyTitle(project.id):'';
 function button(label,parent=document){const node=[...parent.querySelectorAll('button')].find(x=>x.textContent===label);assert.ok(node,'button '+label);return node;}
 function type(target,value){assert.ok(target);target.focus();target.value=value;target.setSelectionRange(value.length,value.length);target.dispatchEvent(new dom.window.Event('input',{bubbles:true}));}
 function select(target,value){target.value=value;target.dispatchEvent(new dom.window.Event('change',{bubbles:true}));}
 function openLibrary(){if(!document.querySelector('.fs-library'))button(options.da?'Bibliotek':'Library').click();}
 function card(title){const result=[...document.querySelectorAll('.fs-library-card')].find(x=>x.querySelector('.fs-library-title')?.textContent===title);assert.ok(result,'card '+title);return result;}
 return {dom,document,wiki,host,editor,model,library,interop,project,originalTitle,button,type,select,openLibrary,card,
  stored:(title=editor.storyTitle)=>model.fromWiki(wiki,title),
  close(){if(editor.root)editor.destroy();dom.window.close();}};
}
function deferred(){let resolve,reject;const promise=new Promise((res,rej)=>{resolve=res;reject=rej;});return {promise,resolve,reject};}
async function settle(){await new Promise(resolve=>setImmediate(resolve));}

test('live library search retains input focus and caret while source and saved filters update results',domOptions,()=>{
 const f=fixture();
 try{
  f.openLibrary();
  const query=f.document.querySelector('.fs-library-search input[type="search"]');
  f.type(query,'zoe');assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'2 stories');
  assert.equal(f.document.activeElement,query);assert.equal(query.selectionStart,3);assert.equal(query.isConnected,true);
  f.type(query,'');
  const selects=f.document.querySelectorAll('.fs-library-search select');
  f.select(selects[0],'example');assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'2 stories');
  assert.equal(f.document.querySelectorAll('.fs-library-example').length,2);
  f.select(selects[0],'ifdb');assert.equal(f.document.querySelectorAll('.fs-library-example').length,0);
  f.card(ifdbEntry.title).querySelector('.fs-library-save').click();
  assert.equal(f.library.isSaved(f.wiki,ifdbEntry.id),true);
  f.button('My library (1)').click();
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'1 story');
  assert.equal(f.document.querySelector('.fs-library-title').textContent,ifdbEntry.title);
  f.document.querySelector('.fs-library-save').click();
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'0 stories');
  assert.equal(f.library.listSaved(f.wiki).length,0);
 }finally{f.close();}
});

test('saved library entries return in a freshly mounted wiki without relying on search state',domOptions,()=>{
 const f=fixture();let g;
 try{
  f.openLibrary();f.card(ifdbEntry.title).querySelector('.fs-library-save').click();
  const bookmarkRows=f.wiki.allTitles().filter(x=>x.startsWith(f.library.SAVED_PREFIX)).map(x=>plain(f.wiki.getTiddler(x).fields));
  g=fixture({rows:bookmarkRows,startLibrary:true});
  g.button('My library (1)').click();
  assert.equal(g.document.querySelector('.fs-library-result-count').textContent,'1 story');
  assert.equal(g.document.querySelector('.fs-library-title').textContent,ifdbEntry.title);
  assert.equal(g.document.querySelector('.fs-library-save').getAttribute('aria-pressed'),'true');
  assert.equal(g.document.querySelector('.fs-library-search input[type="search"]').value,'');
 }finally{f.close();if(g)g.close();}
});

test('catalog labels remain literal text and every rendered source link uses HTTP(S)',domOptions,()=>{
 const attack='<img src=x onerror="window.libraryAttack=1">';
 const f=fixture({entries:[{...ifdbEntry,title:attack,author:'<script>window.libraryAttack=2</script>'}]});
 try{
  f.openLibrary();const card=f.card(attack);
  assert.equal(card.querySelectorAll('img,script,svg,iframe').length,0);
  assert.equal(f.dom.window.libraryAttack,undefined);
  for(const anchor of f.document.querySelectorAll('.fs-library a')){
   assert.match(anchor.href,/^https?:\/\//);assert.equal(anchor.rel,'noopener noreferrer');
  }
 }finally{f.close();}
 const g=fixture({entries:[{...ifdbEntry,url:'javascript:alert(1)'}]});
 try{
  g.openLibrary();assert.equal(g.document.querySelectorAll('.fs-library a').length,0);
  assert.ok(g.document.querySelector('.fs-library [role="alert"]'));
 }finally{g.close();}
});

test('the example import button creates a distinct copy while preserving runtime, provenance and existing stories',domOptions,async()=>{
 const originalRows=JSON.parse(examples.quack),f=fixture({rows:originalRows});
 try{
  const original=f.model.fromWiki(f.wiki,originalRows[0].title),draft=f.stored(f.originalTitle);
  f.openLibrary();f.button('Try an example').click();
  const entry=exampleEntries.find(x=>x.example==='quack');
  f.card(entry.title).querySelector('.fs-library-import-button').click();await settle();
  const imported=f.stored();
  assert.notEqual(imported.id,original.id);assert.notEqual(imported.id,draft.id);
  assert.equal(imported.metadata.htmlTemplate,original.metadata.htmlTemplate);
  assert.deepEqual(plain(imported.passages),plain(original.passages));
  assert.deepEqual(plain(imported.metadata.example),plain(original.metadata.example));
  assert.equal(imported.metadata.library.id,entry.id);assert.equal(imported.metadata.library.url,entry.url);
  assert.equal(imported.metadata.library.author,entry.author);
  assert.deepEqual(plain(f.model.fromWiki(f.wiki,originalRows[0].title)),plain(original));
  assert.deepEqual(plain(f.stored(f.originalTitle)),plain(draft));
  assert.equal(f.editor.tab,'write');assert.equal(f.document.querySelector('.fs-library'),null);
 }finally{f.close();}
});

test('external file import saves catalog provenance and carries it into portable Twee metadata',domOptions,async()=>{
 const f=fixture();
 try{
  f.openLibrary();f.card(ifdbEntry.title).querySelector('.fs-library-import-button').click();
  const input=f.card(ifdbEntry.title).querySelector('.fs-library-file');
  Object.defineProperty(input,'files',{value:[{name:'door.twee',text:async()=>twee}]});
  input.dispatchEvent(new f.dom.window.Event('change',{bubbles:true}));await settle();
  const imported=f.stored();
  assert.equal(imported.title,'An imported door');assert.equal(imported.author,ifdbEntry.author);
  assert.equal(imported.metadata.library.id,ifdbEntry.id);assert.equal(imported.metadata.library.source,'ifdb');
  assert.equal(imported.metadata.library.url,ifdbEntry.url);assert.equal(imported.metadata.library.license,'');
  assert.match(imported.metadata.library.importedAt,/^\d{4}-\d\d-\d\dT/);
  assert.deepEqual(plain(imported.metadata.storyData['forge-library-source']),plain(imported.metadata.library));
  const roundTrip=f.interop.parseTwee(f.interop.exportTwee(imported)).project;
  assert.deepEqual(plain(roundTrip.metadata.storyData['forge-library-source']),plain(imported.metadata.library));
 }finally{f.close();}
});

test('a delayed file import saves the draft typed while the file is being read',domOptions,async()=>{
 const f=fixture(),file=deferred();
 try{
  const pending=f.editor.importStory({name:'door.twee',text:()=>file.promise},ifdbEntry);
  f.type(f.document.querySelector('textarea[name="scene-text"]'),'New draft typed while importing');
  assert.equal(f.stored(f.originalTitle).passages[0].text,'The original draft.');
  file.resolve(twee);assert.equal(await pending,true);
  assert.equal(f.stored(f.originalTitle).passages[0].text,'New draft typed while importing');
  assert.equal(f.stored().title,'An imported door');
 }finally{f.close();}
});

test('a delayed import cannot replace a competing writer or discard the local draft',domOptions,async()=>{
 const f=fixture(),file=deferred();
 try{
  const before=f.model.listStories(f.wiki).length;
  const pending=f.editor.importStory({name:'door.twee',text:()=>file.promise},ifdbEntry);
  f.type(f.document.querySelector('textarea[name="scene-text"]'),'Local draft while importing');
  const remote=f.stored(f.originalTitle);remote.passages[0].text='Another writer changed this';f.model.saveProject(f.wiki,remote);
  file.resolve(twee);assert.equal(await pending,false);
  assert.equal(f.model.listStories(f.wiki).length,before);
  assert.equal(f.stored(f.originalTitle).passages[0].text,'Another writer changed this');
  assert.equal(f.editor.project.passages[0].text,'Local draft while importing');
  assert.equal(f.editor._externalPending,true);
 }finally{f.close();}
});

test('direct URL import uses credential-free CORS fetch and preserves its resolved download source',domOptions,async()=>{
 const calls=[];
 const f=fixture({fetch:async(url,options)=>{
  calls.push({url,options});
  return {ok:true,url:'https://stories.example/resolved/door.twee',headers:{get:()=>null},body:null,text:async()=>twee};
 }});
 try{
  assert.equal(await f.editor.importStoryUrl('https://stories.example/door.twee',ifdbEntry),true);
  assert.equal(calls.length,1);assert.equal(calls[0].options.mode,'cors');assert.equal(calls[0].options.credentials,'omit');
  assert.equal(calls[0].options.referrerPolicy,'no-referrer');
  assert.equal(f.stored().metadata.library.downloadUrl,'https://stories.example/resolved/door.twee');
  const count=f.model.listStories(f.wiki).length;
  assert.equal(await f.editor.importStoryUrl('javascript:alert(1)',ifdbEntry),false);
  assert.equal(calls.length,1);assert.equal(f.model.listStories(f.wiki).length,count);
 }finally{f.close();}
});

test('closing the editor aborts a pending URL fetch and prevents later imports from writing',domOptions,async()=>{
 const download=deferred();let signal;
 const f=fixture({fetch:(url,options)=>{signal=options.signal;return download.promise;}});
 try{
  const before=f.model.listStories(f.wiki).length;
  const pending=f.editor.importStoryUrl('https://stories.example/door.twee',ifdbEntry);
  assert.ok(signal);f.editor.destroy();assert.equal(signal.aborted,true);
  download.resolve({ok:true,url:'https://stories.example/door.twee',headers:{get:()=>null},body:null,text:async()=>twee});
  assert.equal(await pending,false);assert.equal(f.model.listStories(f.wiki).length,before);
 }finally{f.close();}
});

test('a library-first widget works without an existing story and imports its first example',domOptions,async()=>{
 const f=fixture({empty:true,startLibrary:true,da:true});
 try{
  assert.equal(f.editor.project,null);assert.ok(f.document.querySelector('.fs-library'));
  assert.equal(f.document.querySelector('.fs-new-story'),null);
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'4 historier');
  f.button('Prøv et eksempel').click();
  const entry=exampleEntries.find(x=>x.example==='couloirs');
  f.card(entry.title).querySelector('.fs-library-import-button').click();await settle();
  assert.equal(f.model.listStories(f.wiki).length,1);assert.equal(f.stored().language,'fr');
  assert.equal(f.stored().metadata.library.id,entry.id);
  assert.ok(f.document.querySelector('textarea[name="scene-text"]'));
 }finally{f.close();}
});

test('a delayed import flushes a focused scene name before replacing the editor pane',domOptions,async()=>{
 const f=fixture(),file=deferred();
 try{
  const pending=f.editor.importStory({name:'door.twee',text:()=>file.promise},ifdbEntry);
  const input=f.document.querySelector('.fs-scene-name');f.type(input,'A newly named scene');
  assert.notEqual(f.stored(f.originalTitle).passages[0].name,input.value,'the field has not emitted change');
  file.resolve(twee);assert.equal(await pending,true);
  assert.equal(f.stored(f.originalTitle).passages[0].name,'A newly named scene');
  assert.equal(f.stored().title,'An imported door');
 }finally{f.close();}
});

test('bookmark changes elsewhere update the library without replacing a focused search',domOptions,()=>{
 const f=fixture();
 try{
  f.openLibrary();
  const query=f.document.querySelector('.fs-library-search input[type="search"]');f.type(query,'zoe');
  f.library.saveEntry(f.wiki,ifdbEntry);
  f.editor.refresh({[f.library.savedTitle(ifdbEntry.id)]:{modified:true}});
  assert.equal(f.document.activeElement,query);assert.equal(query.selectionStart,3);assert.equal(query.isConnected,true);
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'2 stories');
  assert.equal(f.card(ifdbEntry.title).querySelector('.fs-library-save').getAttribute('aria-pressed'),'true');
  assert.ok(f.button('My library (1)'));
 }finally{f.close();}
});

test('a bookmark removed elsewhere preserves an open import form until the user closes it',domOptions,()=>{
 const f=fixture();
 try{
  f.openLibrary();f.card(ifdbEntry.title).querySelector('.fs-library-save').click();
  f.button('My library (1)').click();
  f.card(ifdbEntry.title).querySelector('.fs-library-import-button').click();
  const input=f.card(ifdbEntry.title).querySelector('input[type="url"]');
  input.value='https://stories.example/my-draft.twee';input.focus();
  f.library.removeEntry(f.wiki,ifdbEntry.id);
  f.editor.refresh({[f.library.savedTitle(ifdbEntry.id)]:{deleted:true}});
  assert.equal(input.isConnected,true);assert.equal(f.document.activeElement,input);
  assert.equal(input.value,'https://stories.example/my-draft.twee');
  assert.equal(f.card(ifdbEntry.title).querySelector('.fs-library-save').getAttribute('aria-pressed'),'false');
  assert.ok(f.button('My library (0)'));
  f.button('Close import').click();
  assert.equal(f.document.querySelector('.fs-library-import'),null);
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'0 stories');
  assert.equal(f.document.activeElement,f.document.querySelector('.fs-library-result-count'));
 }finally{f.close();}
});

test('closing the library before a queued example action runs prevents an unexpected import',domOptions,async()=>{
 const f=fixture();
 try{
  const before=f.model.listStories(f.wiki).length;
  f.openLibrary();f.button('Try an example').click();
  const entry=exampleEntries.find(x=>x.example==='quack');
  f.card(entry.title).querySelector('.fs-library-import-button').click();
  f.button('Back to writing').click();
  await settle();
  assert.equal(f.model.listStories(f.wiki).length,before);
  assert.equal(f.editor.storyTitle,f.originalTitle);
  assert.equal(f.editor.tab,'write');
 }finally{f.close();}
});

test('edits in another story widget do not reset an active library import panel',domOptions,()=>{
 const f=fixture();
 try{
  f.openLibrary();f.card(ifdbEntry.title).querySelector('.fs-library-import-button').click();
  const input=f.card(ifdbEntry.title).querySelector('input[type="url"]');
  input.value='https://stories.example/still-typing.twee';input.focus();
  const edited=f.stored(f.originalTitle);edited.passages[0].text='An edit from the other writer';
  f.model.saveProject(f.wiki,edited);
  f.editor.refresh({[f.originalTitle]:{modified:true}});
  assert.equal(input.isConnected,true);assert.equal(f.document.activeElement,input);
  assert.equal(input.value,'https://stories.example/still-typing.twee');
  assert.equal(f.editor.project.passages[0].text,'An edit from the other writer');
 }finally{f.close();}
});
