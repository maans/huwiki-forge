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
const readerCss=await readFile(new URL('../plugins/story-studio/src/reader.css',import.meta.url),'utf8');
const fullCatalog=JSON.parse(await readFile(new URL('../plugins/story-studio/data/library-catalog.json',import.meta.url),'utf8'));
const exampleFiles=[
 ['quack','../editions/twister-quack/tiddlers/story.json'],
 ['couloirs','../editions/twister-couloirs/tiddlers/story.json'],
 ...['returneringen','vennen','ulykken','robin-hood','pillen','redningsbaaden','laegen','dommeren','vagten','doedshjaelp'].flatMap(id=>[
  ['dilemma-'+id,'../stories/dilemmas/'+id+'/story.json'],
  ['dilemma-'+id+'-en','../stories/dilemmas/en/'+id+'/story.json']
 ])
];
const examples=Object.fromEntries(await Promise.all(exampleFiles.map(async([id,path])=>[id,await readFile(new URL(path,import.meta.url),'utf8')])));
const builtPlugin=JSON.parse(await readFile(new URL('../plugins/story-studio/dist/plugin.json',import.meta.url),'utf8'));
const bundledTiddlers=JSON.parse(builtPlugin.text).tiddlers;
for(const entry of fullCatalog.entries.filter(entry=>entry.example?.startsWith('filosofi-'))) {
 examples[entry.example]=bundledTiddlers[base+'library/examples/'+entry.example].text;
}
const bundledFiles=Object.fromEntries(await Promise.all(['tbc.html','chapbook-variables.twee','mad-wizard.html'].map(async filename=>[filename,await readFile(new URL('../fixtures/twine-library/'+filename,import.meta.url),'utf8')])));
const importableFixtureCount=Object.keys(examples).length+Object.keys(bundledFiles).length;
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
 wiki.addTiddler({title:base+'reader.css',type:'text/plain',text:readerCss});
 wiki.addTiddler({title:'$:/language',text:options.da?'$:/languages/da-DK':'$:/languages/en-GB'});
 wiki.addTiddler({title:base+'library/catalog',type:'application/json',text:JSON.stringify({...fullCatalog,entries:options.entries||testEntries})});
 for(const [id,text] of Object.entries(examples))wiki.addTiddler({title:base+'library/examples/'+id,type:'application/json',text});
 wiki.addTiddlers(options.rows||[]);
 for(const [filename,text] of Object.entries(bundledFiles))wiki.addTiddler({title:base+'library/files/'+filename.split('.')[0],type:'text/plain',filename,text});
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
 function openLibrary(){if(!document.querySelector('.fs-library'))button(wiki.getTiddlerText('$:/language').startsWith('$:/languages/da')?'Bibliotek':'Library').click();}
 function card(title){const result=[...document.querySelectorAll('.fs-library-card')].find(x=>x.querySelector('.fs-library-title')?.textContent===title);assert.ok(result,'card '+title);return result;}
 return {dom,document,wiki,host,editor,model,library,interop,project,originalTitle,button,type,select,openLibrary,card,
  stored:(title=editor.storyTitle)=>model.fromWiki(wiki,title),
  close(){if(editor.root)editor.destroy();dom.window.close();}};
}
function deferred(){let resolve,reject;const promise=new Promise((res,rej)=>{resolve=res;reject=rej;});return {promise,resolve,reject};}
async function settle(){await new Promise(resolve=>setImmediate(resolve));}

test('reading a bundled library story keeps the draft intact and copies only on request',domOptions,async()=>{
 const f=fixture();
 try{
  const before=JSON.stringify(f.stored());f.openLibrary();
  f.card('Histoire de couloirs').querySelector('.fs-library-read-button').click();await settle();
  assert.equal(f.model.listStories(f.wiki).length,1);assert.equal(f.editor.storyTitle,f.originalTitle);
  const dialog=f.document.querySelector('dialog');assert.ok(dialog);assert.match(dialog.querySelector('iframe').srcdoc,/Histoire de couloirs/);
  f.button('Edit a copy',dialog).click();await settle();
  assert.equal(f.model.listStories(f.wiki).length,2);assert.equal(f.stored().title,'Histoire de couloirs');
  assert.equal(f.stored().metadata.library.id,'example:couloirs');
  assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);assert.equal(f.editor.tab,'write');
 }finally{f.close();}
});

test('home opens the fourteen illustrated classroom stories, preserves the draft until copying, and Explore leaves the collection',domOptions,async()=>{
 const f=fixture({da:true});
 try{
  f.type(f.document.querySelector('textarea[name="scene-text"]'),'My draft before exploring the classroom stories.');
  f.button('Start').click();
  const before=JSON.stringify(f.stored(f.originalTitle));
  assert.equal(f.stored(f.originalTitle).passages[0].text,'My draft before exploring the classroom stories.');
  const classroomEntry=f.document.querySelector('button.fs-classroom-entry');assert.ok(classroomEntry);
  classroomEntry.click();
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'14 historier');
  assert.deepEqual([...f.document.querySelectorAll('.fs-library-title')].map(node=>node.textContent),[
   'Achilleus og skildpadden','De ekstra 5.000 kroner','Den sidste pille','Den sjette patient','Dommen og datteren','Et ønske, et ansvar','Gyges’ ring','Hvem bliver i båden?','Min ven søger jobbet','På vej til ulykken','Platons hulelignelse','Robin Hood – pengenes pris','Theseus’ skib','Under vagtens tvang'
  ]);
  for(const card of f.document.querySelectorAll('.fs-library-card')){
   const image=card.querySelector('.fs-library-cover');assert.ok(image);
   assert.match(image.getAttribute('src'),/^https:\/\/forge\.xn--mns-ula\.dk\/stories\/(?:dilemmas|filosofi)\/assets\/[a-z-]+\.webp$/);
  }
  let filters=f.document.querySelectorAll('.fs-library-search select');
  assert.equal(filters[1].value,'da');assert.equal(filters[2].value,'forge');
  assert.equal(f.model.listStories(f.wiki).length,1);
  f.card('Min ven søger jobbet').querySelector('.fs-library-read-button').click();await settle();
  const dialog=f.document.querySelector('dialog');assert.ok(dialog);
  assert.match(dialog.querySelector('iframe').srcdoc,/Min ven søger jobbet/);
  assert.equal(f.model.listStories(f.wiki).length,1);
  assert.equal(f.editor.storyTitle,f.originalTitle);
  assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);
  f.button('Redigér en kopi',dialog).click();await settle();
  assert.equal(f.model.listStories(f.wiki).length,2);
  assert.equal(f.stored().title,'Min ven søger jobbet');
  assert.notEqual(f.stored().id,'dilemma-vennen');
  assert.equal(f.stored().metadata.library.id,'example:dilemma-vennen');
  assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);
  f.openLibrary();f.button('Udforsk').click();
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,testEntries.length+' historier');
  filters=f.document.querySelectorAll('.fs-library-search select');
  assert.equal(filters[1].value,'');assert.equal(filters[2].value,'');
  assert.equal(f.button('Dilemmaer til klassen').getAttribute('aria-pressed'),'false');
  f.select(filters[0],'ifdb');assert.ok(f.card(ifdbEntry.title));
 }finally{f.close();}
});

test('changing UI language flushes focused scene text and scene names before rendering the translated workspace',domOptions,()=>{
 const f=fixture({da:true});
 try{
  const text='The current draft has not lost focus yet.';
  f.type(f.document.querySelector('textarea[name="scene-text"]'),text);
  assert.equal(f.stored().passages[0].text,'The original draft.');
  f.wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});
  f.editor.refresh({'$:/language':{modified:true}});
  assert.equal(f.stored().passages[0].text,text);
  assert.equal(f.document.querySelector('textarea[name="scene-text"]').value,text);
  assert.ok(f.button('Write'));
  const name=f.document.querySelector('.fs-scene-name');
  f.type(name,'The scene name also survives');
  f.wiki.addTiddler({title:'$:/language',text:'$:/languages/da-DK'});
  f.editor.refresh({'$:/language':{modified:true}});
  assert.equal(f.stored().passages[0].name,'The scene name also survives');
  assert.equal(f.document.querySelector('.fs-scene-name').value,'The scene name also survives');
  assert.equal(f.stored().passages[0].text,text);assert.ok(f.button('Skriv'));
  assert.equal(f.model.listStories(f.wiki).length,1);
 }finally{f.close();}
});

test('switching classroom UI language selects the matching fourteen stories and translates license text without changing a draft',domOptions,()=>{
 const f=fixture({da:true});
 const daTitles=['De ekstra 5.000 kroner','Min ven søger jobbet','På vej til ulykken','Robin Hood – pengenes pris','Den sidste pille','Hvem bliver i båden?','Den sjette patient','Dommen og datteren','Under vagtens tvang','Et ønske, et ansvar','Achilleus og skildpadden','Gyges’ ring','Platons hulelignelse','Theseus’ skib'];
 const enTitles=['The Extra 5,000 Kroner','My Friend Wants the Job','On the Way to the Accident','Robin Hood – The Price of a Gift','The Last Pill','Who Stays in the Boat?','The Sixth Patient','The Verdict and the Daughter','Under the Guard’s Coercion','A Wish, a Responsibility','Achilles and the Tortoise','The Ring of Gyges','Plato’s Cave','The Ship of Theseus'];
 const titles=()=>[...f.document.querySelectorAll('.fs-library-title')].map(node=>node.textContent).sort();
 const filter=()=>f.document.querySelectorAll('.fs-library-search select')[1];
 const licenses=()=>[...f.document.querySelectorAll('.fs-library-rights a')].map(node=>node.textContent);
 const switchLanguage=code=>{
  f.wiki.addTiddler({title:'$:/language',text:'$:/languages/'+code});
  f.editor.refresh({'$:/language':{modified:true}});
 };
 try{
  f.type(f.document.querySelector('textarea[name="scene-text"]'),'Vores egen historie skal bevares, når sproget skifter.');
  f.button('Start').click();
  f.document.querySelector('button.fs-classroom-entry').click();
  const before=JSON.stringify(f.stored(f.originalTitle));
  assert.deepEqual(titles(),daTitles.slice().sort());
  switchLanguage('en-GB');
  assert.deepEqual(titles(),enTitles.slice().sort());
  assert.equal(filter().value,'en');
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'14 stories');
  assert.deepEqual(licenses(),Array(10).fill('MIT (new text and branching)'));
  assert.equal(f.document.querySelector('.fs-library-collection-link a').href,'https://forge.xn--mns-ula.dk/stories/dilemmas/en/');
  assert.match(f.document.querySelector('.fs-library-lead').textContent,/English/);
  assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);

  // Content language remains selectable independently of the surrounding UI.
  f.select(filter(),'da');
  assert.deepEqual(titles(),daTitles.slice().sort());
  assert.deepEqual(licenses(),Array(10).fill('MIT (new text and branching)'));
  switchLanguage('da-DK');
  assert.deepEqual(titles(),daTitles.slice().sort());assert.equal(filter().value,'da');
  assert.deepEqual(licenses(),Array(10).fill('MIT (ny tekst og forgreninger)'));
  assert.equal(f.document.querySelector('.fs-library-collection-link a').href,'https://forge.xn--mns-ula.dk/stories/dilemmas/');
  switchLanguage('en-GB');
  assert.deepEqual(titles(),enTitles.slice().sort());
  assert.equal(f.model.listStories(f.wiki).length,1);assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);
 }finally{f.close();}
});

test('English classroom reading and copying retain English prose, artwork and provenance alongside the existing story',domOptions,async()=>{
 const f=fixture();
 try{
  f.type(f.document.querySelector('textarea[name="scene-text"]'),'A draft written before reading the translated story.');
  f.openLibrary();f.button('Classroom dilemmas').click();
  const before=JSON.stringify(f.stored(f.originalTitle));
  assert.equal(f.document.querySelectorAll('.fs-library-card').length,14);
  f.card('My Friend Wants the Job').querySelector('.fs-library-read-button').click();await settle();
  const dialog=f.document.querySelector('dialog'),frame=dialog.querySelector('iframe');
  const htmlDoc=new f.dom.window.DOMParser().parseFromString(frame.srcdoc,'text/html');
  const payload=JSON.parse(htmlDoc.getElementById('forge-story-data').textContent);
  assert.equal(payload.language,'en');assert.equal(payload.title,'My Friend Wants the Job');
  assert.match(payload.passages[0].text,/\*\*Talk together:\*\*/);
  assert.equal(payload.metadata.classroom,true);assert.equal(payload.metadata.theme,'teal');
  assert.equal(payload.passages[0].image,'https://forge.xn--mns-ula.dk/stories/dilemmas/assets/vennen.webp');
  assert.equal(f.model.listStories(f.wiki).length,1);assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);
  f.button('Edit a copy',dialog).click();await settle();
  const copied=f.stored();
  assert.equal(copied.language,'en');assert.equal(copied.title,payload.title);
  assert.notEqual(copied.id,'dilemma-vennen-en');
  assert.equal(copied.metadata.library.id,'example:dilemma-vennen-en');
  assert.equal(copied.metadata.library.url,'https://forge.xn--mns-ula.dk/stories/dilemmas/en/vennen/');
  assert.equal(copied.passages[0].text,payload.passages[0].text);
  assert.equal(copied.passages[0].image,payload.passages[0].image);
  assert.equal(copied.passages.length,25);assert.equal(f.editor.tab,'write');
  assert.equal(f.model.listStories(f.wiki).length,2);assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);
 }finally{f.close();}
});

test('live library search retains input focus and caret while source and saved filters update results',domOptions,()=>{
 const f=fixture();
 try{
  f.openLibrary();
  const query=f.document.querySelector('.fs-library-search input[type="search"]');
  f.type(query,'zoe');assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'2 stories');
  assert.equal(f.document.activeElement,query);assert.equal(query.selectionStart,3);assert.equal(query.isConnected,true);
  f.type(query,'');
  const selects=f.document.querySelectorAll('.fs-library-search select');
  f.select(selects[0],'ready');assert.equal(f.document.querySelector('.fs-library-result-count').textContent,importableFixtureCount+' stories');
  assert.equal(f.document.querySelectorAll('.fs-library-import-button').length,Math.min(18,importableFixtureCount));
  f.select(selects[1],'fr');assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'1 story');
  f.select(selects[1],'');
  f.select(selects[2],'chapbook');assert.equal(f.document.querySelector('.fs-library-result-count').textContent,'1 story');
  f.select(selects[2],'');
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
  f.openLibrary();f.select(f.document.querySelector('.fs-library-search select'),'ifdb');f.card(ifdbEntry.title).querySelector('.fs-library-save').click();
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
  f.openLibrary();
  const entry=exampleEntries.find(x=>x.example==='quack');
  f.type(f.document.querySelector('.fs-library-search input[type="search"]'),entry.title);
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

test('external cards keep reading links without offering an import they cannot perform',domOptions,()=>{
 const f=fixture();
 try{
  f.openLibrary();
  f.select(f.document.querySelector('.fs-library-search select'),'ifdb');
  assert.ok(f.card(ifdbEntry.title).querySelector('a[href^="https://ifdb.org/"]'));
  const ifdbCard=f.card(ifdbEntry.title);
  assert.equal(ifdbCard.querySelector('.fs-library-import-button'),null);
  assert.equal(ifdbCard.querySelector('.fs-library-import-file'),null);
  assert.equal(ifdbCard.querySelector('.fs-library-import-panel'),null);
  assert.equal(ifdbCard.querySelector('input[type="file"],input[type="url"]'),null);
  assert.ok(f.button('Import'));
  const query=f.document.querySelector('.fs-library-search input[type="search"]');
  f.select(f.document.querySelector('.fs-library-search select'),'all');
  f.type(query,'One King to Loot');
  const card=f.card('One King to Loot them All');
  assert.match(card.textContent,/Noncommercial use only/);
  assert.match(card.querySelector('.fs-library-rights a').href,/creativecommons/);
  assert.equal(card.querySelector('.fs-library-import-button'),null);
  assert.equal(card.querySelector('.fs-library-import-file'),null);
 }finally{f.close();}
});

test('new HTML and Twee cards create editable projects and carry license provenance through export',domOptions,async()=>{
 const f=fixture();
 try{
  for(const id of ['tbc','chapbook-variables','mad-wizard']){
   f.openLibrary();
   const entry=exampleEntries.find(x=>x.example===id);
   f.type(f.document.querySelector('.fs-library-search input[type="search"]'),entry.title);
   f.card(entry.title).querySelector('.fs-library-import-button').click();await settle();
   const imported=f.stored();
   assert.equal(imported.title,entry.title);assert.equal(imported.author,entry.author);
   assert.equal(imported.metadata.library.license,entry.license);
   assert.equal(imported.metadata.library.licenseUrl,entry.licenseUrl);
   assert.equal(imported.metadata.library.sourceUrl,entry.sourceUrl);
   assert.equal(Boolean(imported.metadata.htmlTemplate),id!=='chapbook-variables');
   assert.ok(f.document.querySelector('textarea[name="scene-text"]'));
   const roundTrip=f.interop.parseTwee(f.interop.exportTwee(imported)).project;
   assert.deepEqual(plain(roundTrip.metadata.storyData['forge-library-source']),plain(imported.metadata.library));
  }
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

test('closing the editor prevents an unfinished file import from writing',domOptions,async()=>{
 const file=deferred(),f=fixture();
 try{
  const before=f.model.listStories(f.wiki).length;
  const pending=f.editor.importStory({name:'door.twee',text:()=>file.promise});
  f.editor.destroy();
  file.resolve(twee);
  assert.equal(await pending,false);
  assert.equal(f.model.listStories(f.wiki).length,before);
 }finally{f.close();}
});

test('a library-first widget works without an existing story and imports its first example',domOptions,async()=>{
 const f=fixture({empty:true,startLibrary:true,da:true});
 try{
  assert.equal(f.editor.project,null);assert.ok(f.document.querySelector('.fs-library'));
  assert.equal(f.document.querySelector('.fs-new-story'),null);
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,testEntries.length+' historier');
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

test('closing the library before a queued example action runs prevents an unexpected import',domOptions,async()=>{
 const f=fixture();
 try{
  const before=f.model.listStories(f.wiki).length;
  f.openLibrary();
  f.type(f.document.querySelector('.fs-library-search input[type="search"]'),'Quack of Duckness');
  f.card('Quack of Duckness').querySelector('.fs-library-read-button').click();
  f.button('Home').click();
  await settle();
  assert.equal(f.model.listStories(f.wiki).length,before);
  assert.equal(f.editor.storyTitle,f.originalTitle);
  assert.equal(f.editor.tab,'home');
 }finally{f.close();}
});

test('Try an example opens a short Danish reader without importing in one click',domOptions,async()=>{
 const f=fixture({empty:true,startLibrary:true,da:true});
 try {
  f.button('Prøv et eksempel').click();
  await settle();
  assert.equal(f.model.listStories(f.wiki).length,0);
  assert.equal(f.editor.tab,'library');
  assert.match(f.document.querySelector('.fs-reader-preview-frame').srcdoc,/Døren i træet/);
  f.button('Redigér en kopi',f.document.querySelector('dialog')).click();
  assert.equal(f.stored().title,'Døren i træet');
  assert.equal(f.stored().passages.length,3);
  assert.equal(f.stored().passages[0].choices.length,2);
  assert.equal(f.editor.tab,'write');
 } finally {f.close();}
});

test('the toolbar imports an own file without assigning the displayed catalog entry or its license',domOptions,async()=>{
 const entry=exampleEntries.find(x=>x.id==='example:one-king');
 const f=fixture({entries:[entry]});
 try {
  f.openLibrary();
  const input=f.editor.importFile;
  Object.defineProperty(input,'files',{value:[{name:'door.twee',text:async()=>twee}]});
  input.dispatchEvent(new f.dom.window.Event('change'));
  await settle();
  assert.equal(f.stored().title,'An imported door');
  assert.equal(f.stored().metadata.library,undefined);
  assert.equal(f.editor.tab,'write');
 } finally {f.close();}
});

test('a direct Twee URL keeps the result provenance and the final download address',domOptions,async()=>{
 const f=fixture({entries:[ifdbEntry]});
 try {
  f.dom.window.fetch=async (url,options)=>{
   assert.equal(url,'https://stories.example/file.twee');
   assert.equal(options.credentials,'omit');
   return {ok:true,headers:new Headers(),url:'https://stories.example/download/123',text:async()=>twee};
  };
  f.openLibrary();
  assert.equal(await f.editor.importLibraryUrl('https://stories.example/file.twee',ifdbEntry),true);
  assert.equal(f.stored().title,'An imported door');
  assert.equal(f.stored().metadata.library.id,ifdbEntry.id);
  assert.equal(f.stored().metadata.library.downloadUrl,'https://stories.example/download/123');
 } finally {f.close();}
});

test('a missing bundled file gets neither an import button nor a Ready to import label',domOptions,()=>{
 const f=fixture();
 try {
  const entry=exampleEntries.find(x=>x.example==='tbc');
  f.wiki.deleteTiddler(base+'library/files/tbc');
  f.openLibrary();
  f.type(f.document.querySelector('.fs-library-search input[type="search"]'),entry.title);
  const card=f.card(entry.title);
  assert.equal(card.querySelector('.fs-library-import-button'),null);
  assert.doesNotMatch(card.textContent,/Ready to import/);
  f.type(f.document.querySelector('.fs-library-search input[type="search"]'),'');
  f.select(f.document.querySelector('.fs-library-search select'),'ready');
  assert.equal(f.document.querySelector('.fs-library-result-count').textContent,(importableFixtureCount-1)+' stories');
  assert.equal(f.document.querySelectorAll('.fs-library-import-button').length,Math.min(18,importableFixtureCount-1));
 } finally {f.close();}
});

for(const da of [false,true])test('Couloirs reader preview and download preserve the same whole story ('+(da?'da':'en')+')',domOptions,()=>{
 const f=fixture({da});
 try{
  assert.equal(f.editor.importLibraryExample(exampleEntries.find(e=>e.example==='couloirs')),true);
  const before=JSON.stringify(f.stored());f.editor.go('publish');
  f.button(da?'Se læserudgaven':'View reader edition').click();
  const dialog=f.document.querySelector('dialog[open]'),frame=dialog.querySelector('iframe');
  let download;f.editor.download=(...args)=>{download=args;};f.editor.exportStory('html');
  assert.ok(download[0].endsWith('.html'));
  assert.equal(frame.srcdoc.replace(/<script data-forge-preview-storage="1">[\s\S]*?<\/script>/,''),download[1]);
  const doc=new f.dom.window.DOMParser().parseFromString(download[1],'text/html');
  assert.equal(doc.querySelectorAll('tw-passagedata').length,4);
  assert.match(doc.querySelector('tw-passagedata[name="Start"]').textContent,/Vous êtes face à deux portes/);
  assert.equal(frame.getAttribute('sandbox'),'allow-scripts');
  f.button(da?'Tilbage til værkstedet':'Back to the editor',dialog).click();
  assert.equal(f.document.querySelector('dialog'),null);assert.equal(JSON.stringify(f.stored()),before);
 }finally{f.close();}
});


for(const da of [true,false])test('classroom cards expose direct editing and preserve the existing draft ('+(da?'da':'en')+')',domOptions,async()=>{
 const f=fixture({da});
 try{
  f.type(f.document.querySelector('textarea[name="scene-text"]'),'Unfinished work before choosing a classroom story.');
  f.button(da?'Start':'Home').click();
  f.document.querySelector('button.fs-classroom-entry').click();
  const before=JSON.stringify(f.stored(f.originalTitle));
  const card=f.document.querySelector('.fs-library-card');
  const title=card.querySelector('.fs-library-title').textContent;
  const edit=f.button(da?'Redigér en kopi':'Edit a copy',card);
  assert.equal(edit.closest('details'),null);
  assert.ok(edit.classList.contains('fs-primary'));
  edit.click();await settle();
  assert.equal(f.editor.tab,'write');
  assert.ok(f.document.querySelector('textarea[name="scene-text"]'));
  assert.equal(f.model.listStories(f.wiki).length,2);
  assert.equal(f.stored().title,title);
  assert.equal(f.stored().language,da?'da':'en');
  assert.equal(JSON.stringify(f.stored(f.originalTitle)),before);
  assert.equal(f.stored(f.originalTitle).passages[0].text,'Unfinished work before choosing a classroom story.');
 }finally{f.close();}
});
