import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const require=createRequire(import.meta.url),base='$:/plugins/huwiki/story-studio/';
const tw=require('tiddlywiki').TiddlyWiki();tw.boot.argv=['--output','.'];
await new Promise(resolve=>tw.boot.boot(resolve));
const sources=Object.fromEntries(await Promise.all(['model','interop','reader','publisher','preview','library','library-ui','editor'].map(async name=>[base+name+'.js',await readFile(new URL('../plugins/story-studio/src/'+name+'.js',import.meta.url),'utf8')])));
const styles=await readFile(new URL('../plugins/story-studio/src/styles.css',import.meta.url),'utf8');
const readerCss=await readFile(new URL('../plugins/story-studio/src/reader.css',import.meta.url),'utf8');
let JSDOM;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM}=require(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to run the real editor keyboard-save checks'};

function fixture(options={}){
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://twister.test/'}),document=dom.window.document;
 const wiki=new tw.Wiki();
 for(const title of ['$:/core','$:/boot/boot.js','$:/boot/bootprefix.js']){
  const t=tw.wiki.getTiddler(title);if(t)wiki.addTiddler(t);
 }
 wiki.readPluginInfo();wiki.registerPluginTiddlers('plugin');wiki.unpackPluginTiddlers();
 wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});
 wiki.addTiddler({title:base+'reader.css',type:'text/plain',text:readerCss});
 const host=Object.assign(Object.create(tw),{wiki,browser:true,platform:{...tw.platform,isMac:true}}),modules=new Map();
 function load(title){
  if(title.startsWith('$:/core/')&&title!=='$:/core/modules/keyboard.js')return tw.modules.execute(title);
  if(modules.has(title))return modules.get(title);
  const source=sources[title]??wiki.getTiddlerText(title);assert.equal(typeof source,'string',title);
  const exports={};modules.set(title,exports);
  vm.runInNewContext(source,{exports,require:load,$tw:host,window:dom.window,document,console,setTimeout,clearTimeout,crypto:dom.window.crypto},{filename:title});
  return exports;
 }
 const Widget=load('$:/core/modules/widgets/widget.js').widget;
 host.rootWidget=new Widget({type:'widget',children:[]},{wiki,document});
 host.keyboardManager=new (load('$:/core/modules/keyboard.js').KeyboardManager)();
 const model=load(base+'model.js'),project=model.newProject('Keyboard save','en');
 project.passages[0].text='Original text';model.saveProject(wiki,project);
 const Editor=load(base+'editor.js')['forge-story-studio'];
 const editor=new Editor({type:'forge-story-studio',attributes:options.home?{home:{type:'string',value:'yes'}}:{}},{wiki,document,parentWidget:host.rootWidget});
 editor.render(document.body,null);
 const saves=[];
 host.rootWidget.addEventListener('tm-save-wiki',event=>{
  // Exercise the real core save template, not just the editor's draft object.
  const html=wiki.renderTiddler('text/plain',event.param),savedWiki=new tw.Wiki();
  savedWiki.addTiddlers(wiki.deserializeTiddlers('text/html',html));
  saves.push(model.fromWiki(savedWiki,editor.storyTitle));
 });
 document.addEventListener('keydown',event=>host.keyboardManager.handleKeydownEvent(event));
 function key(target,key,modifier={}){
  const event=new dom.window.KeyboardEvent('keydown',{key,keyCode:key.toUpperCase().charCodeAt(0),bubbles:true,cancelable:true,...modifier});
  target.dispatchEvent(event);return event;
 }
 function type(target,value){
  target.focus();target.value=value;target.setSelectionRange(3,3);
  target.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
 }
 return {dom,document,wiki,host,editor,model,saves,key,type,stored:()=>model.fromWiki(wiki,editor.storyTitle),close(){editor.destroy();dom.window.close();}};
}

test('the home screen leads from a new story through writing, trying and sharing without losing the draft',domOptions,()=>{
 const f=fixture({home:true});
 const click=label=>{const b=[...f.document.querySelectorAll('button')].find(x=>x.textContent===label);assert.ok(b,label);b.click();};
 try{
  assert.equal(f.editor.tab,'home');assert.equal(f.document.querySelector('.fs-tabs'),null);
  click('Write a story');
  const title=f.document.querySelector('.fs-new-story input');title.value='My first branching story';
  f.document.querySelector('.fs-new-story').dispatchEvent(new f.dom.window.Event('submit',{bubbles:true,cancelable:true}));
  assert.equal(f.stored().title,'My first branching story');assert.equal(f.stored().passages.length,1);
  assert.deepEqual([...f.document.querySelectorAll('.fs-tabs button')].map(b=>b.textContent),['Write','Try','Share']);
  f.type(f.document.querySelector('[name="scene-text"]'),'You find a door in a tree.');
  click('Try');assert.match(f.document.querySelector('.fs-player-frame').srcdoc,/You find a door in a tree/);
  assert.equal(f.document.querySelector('.fs-sidebar'),null);
  click('Share');let download;f.editor.download=(...args)=>{download=args;};
  click('View reader edition');assert.equal(download,undefined);
  assert.match(f.document.querySelector('dialog iframe').srcdoc,/You find a door in a tree/);
  click('Back to the editor');click('Download HTML file');assert.match(download[1],/You find a door in a tree/);
  click('Write');assert.equal(f.document.querySelector('[name="scene-text"]').value,'You find a door in a tree.');
  click('Story map');assert.equal(f.document.querySelector('.fs-tab[aria-current="page"]').textContent,'Write');
  click('Scene text');assert.equal(f.document.querySelectorAll('.fs-add-scene').length,1);
 }finally{f.close();}
});

test('trying the introductory story is read-only until an explicit copy, and preserves the existing draft',domOptions,()=>{
 const f=fixture({home:true});
 try{
  const before=JSON.stringify(f.stored()),oldTitle=f.editor.storyTitle;
  f.editor.previewIntroStory();
  assert.equal(f.model.listStories(f.wiki).length,1);assert.equal(f.editor.storyTitle,oldTitle);
  const dialog=f.document.querySelector('dialog');assert.match(dialog.querySelector('iframe').srcdoc,/The door in the tree/);
  [...dialog.querySelectorAll('button')].find(b=>b.textContent==='Edit a copy').click();
  assert.equal(f.model.listStories(f.wiki).length,2);assert.notEqual(f.editor.storyTitle,oldTitle);
  assert.equal(JSON.stringify(f.model.fromWiki(f.wiki,oldTitle)),before);
  assert.equal(f.stored().passages.length,3);assert.equal(f.stored().passages[0].choices.length,2);
  assert.equal(f.model.validate(f.stored()).length,0);assert.equal(f.editor.tab,'write');
 }finally{f.close();}
});

for(const [name,modifier] of [['Ctrl',{ctrlKey:true}],['Cmd',{metaKey:true}]]){
 test(name+'+S saves the focused scene text through the ordinary core saver',domOptions,()=>{
  const f=fixture();
  try{
   const input=f.document.querySelector('textarea[name="scene-text"]');
   f.type(input,'Text typed without leaving the field');
   assert.equal(f.stored().passages[0].text,'Original text','the field has not emitted change');
   const event=f.key(input,'s',modifier);
   assert.equal(f.saves.length,1);assert.equal(f.saves[0].passages[0].text,input.value);
   assert.equal(f.stored().passages[0].text,input.value);
   assert.equal(f.document.activeElement,input);assert.equal(input.selectionStart,3);assert.equal(input.selectionEnd,3);
   assert.equal(event.defaultPrevented,true,'the core shortcut still handles the save event');
  }finally{f.close();}
 });
 test(name+'+S also flushes the deferred scene name without replacing its focused input',domOptions,()=>{
  const f=fixture();
  try{
   const input=f.document.querySelector('.fs-scene-name'),oldName=f.stored().passages[0].name;
   f.type(input,'Renamed before blur');assert.equal(f.stored().passages[0].name,oldName);
   f.key(input,'s',modifier);
   assert.equal(f.saves.length,1);assert.equal(f.saves[0].passages[0].name,'Renamed before blur');
   assert.equal(f.document.querySelector('.fs-scene-name'),input);assert.equal(f.document.activeElement,input);
   assert.equal(input.selectionStart,3);assert.equal(input.selectionEnd,3);
  }finally{f.close();}
 });
}

test('ordinary typing and unrelated shortcuts keep the draft, focus and caret without triggering save',domOptions,()=>{
 const f=fixture();
 try{
  const input=f.document.querySelector('textarea[name="scene-text"]');f.type(input,'Still writing');
  assert.equal(f.key(input,'x').defaultPrevented,false);
  assert.equal(f.key(input,'s',{altKey:true}).defaultPrevented,false);
  assert.equal(f.saves.length,0);assert.equal(f.stored().passages[0].text,'Original text');
  assert.equal(f.document.activeElement,input);assert.equal(input.selectionStart,3);
  input.dispatchEvent(new f.dom.window.Event('change',{bubbles:true}));
  assert.equal(f.stored().passages[0].text,'Still writing','ordinary blur/change behavior is retained');
 }finally{f.close();}
});

test('keyboard save detects another writer before refresh and blocks a stale overwrite or download',domOptions,()=>{
 const f=fixture();
 try{
  const input=f.document.querySelector('textarea[name="scene-text"]');f.type(input,'Local unfinished edit');
  const other=f.stored();other.passages[0].text='Other writer latest text';f.model.saveProject(f.wiki,other);
  assert.equal(f.editor._externalPending,false,'no widget refresh has run yet');
  const event=f.key(input,'s',{ctrlKey:true});
  assert.equal(event.defaultPrevented,true);assert.equal(f.saves.length,0);
  assert.equal(f.stored().passages[0].text,'Other writer latest text');
  assert.equal(f.editor.project.passages[0].text,'Local unfinished edit');
  assert.equal(f.editor._externalPending,true);assert.match(f.document.body.textContent,/changed elsewhere/);
  assert.equal(f.document.activeElement,input);assert.equal(input.selectionStart,3);
 }finally{f.close();}
});

test('the commit guard still allows a newly created project with no stored title',domOptions,()=>{
 const f=fixture();
 try{
  const project=f.model.newProject('New unsaved project','en');project.passages[0].text='First draft';
  f.editor.project=project;f.editor.storyTitle='';f.editor.markDirty();
  assert.equal(f.editor.commit(),true);assert.equal(f.stored().title,'New unsaved project');
  assert.equal(f.stored().passages[0].text,'First draft');
 }finally{f.close();}
});

test('the actual TiddlyWiki stylesheet renderer preserves CSS variables and an enabled primary button',domOptions,()=>{
 const f=fixture();
 try{
  f.wiki.addTiddler({title:base+'styles',type:'text/vnd.tiddlywiki',text:styles});
  f.wiki.addTiddler({title:'$:/palettes/Vanilla',type:'application/json',text:JSON.stringify({background:'#fff',foreground:'#243544','muted-foreground':'#65717a','tiddler-border':'#ddd','very-muted-foreground':'#aaa'})});
  const css=f.wiki.renderText('text/plain','text/vnd.tiddlywiki','\\import [subfilter{$:/core/config/GlobalImportFilter}]\n<$transclude $tiddler="'+base+'styles" $mode="block"/>');
  const style=f.document.createElement('style');style.textContent=css;f.document.head.appendChild(style);
  const computed=f.dom.window.getComputedStyle(f.editor.root);
  assert.equal(computed.getPropertyValue('--fs-accent').trim(),'#92592f');
  assert.match(css,/var\(--fs-accent\)/);
  f.editor.go('publish');
  const button=f.document.querySelector('.fs-publish-preview .fs-primary');
  assert.equal(button.disabled,false);assert.equal(button.textContent,'View reader edition');
  assert.equal(f.document.querySelector('.fs-export-main'),null,'export cards do not pretend to be a selected option');
  assert.equal(f.document.querySelector('.fs-publication-formats').open,false);
  let download;
  f.editor.download=(...args)=>{download=args;};button.click();
  assert.ok(f.document.querySelector('dialog iframe'),'the main action opens the reader');
  assert.equal(download,undefined,'opening the reader does not download a file');
  f.editor.closeReaderPreview();
  [...f.document.querySelectorAll('.fs-publication-actions button')].find(b=>b.textContent==='Download HTML file').click();
  assert.match(download[0],/\.html$/);assert.match(download[1],/Original text/);
 }finally{f.close();}
});

test('scene cards move the selection and editor together, including from the publication view',domOptions,()=>{
 const f=fixture();
 try{
  f.editor.addScene();const second=f.editor.sceneId;
  f.editor.go('publish');
  assert.equal(f.document.querySelector('.fs-sidebar'),null,'Share focuses on the reader edition');
  [...f.document.querySelectorAll('.fs-tab')].find(b=>b.textContent==='Write').click();
  let cards=f.document.querySelectorAll('.fs-scene-card');cards[0].click();
  assert.equal(f.editor.tab,'write');assert.equal(f.document.querySelector('.fs-scene-name').value,f.editor.project.passages[0].name);
  assert.equal(f.document.querySelectorAll('.fs-scene-card[aria-current="true"]').length,1);
  cards=f.document.querySelectorAll('.fs-scene-card');cards[1].click();
  assert.equal(f.editor.sceneId,second);assert.equal(f.document.querySelectorAll('.fs-scene-card.fs-selected').length,1);
  assert.equal(f.document.querySelector('.fs-scene-card[aria-current="true"]'),f.document.querySelectorAll('.fs-scene-card')[1]);
 }finally{f.close();}
});

test('reader preview flushes the draft and uses the exported reader without changing its project',domOptions,()=>{
 const f=fixture();
 try{
  f.type(f.document.querySelector('textarea[name="scene-text"]'),'The latest scene, before blur.');
  f.editor.openReaderPreview();
  const dialog=f.document.querySelector('dialog[open]'),frame=dialog.querySelector('iframe');
  assert.ok(dialog);assert.equal(frame.getAttribute('sandbox'),'allow-scripts');
  assert.equal(frame.getAttribute('allow'),'autoplay; fullscreen *');
  assert.equal(f.stored().passages[0].text,'The latest scene, before blur.');
  const before=JSON.stringify(f.stored());let download;
  f.editor.download=(...args)=>{download=args;};f.editor.exportStory('html');
  const marker=frame.srcdoc.match(/<script data-forge-preview-storage="1">[\s\S]*?<\/script>/)[0];
  assert.equal(frame.srcdoc.replace(marker,''),download[1]);
  assert.equal(JSON.stringify(f.stored()),before);
  [...dialog.querySelectorAll('button')].find(b=>b.textContent==='Back to the editor').click();
  assert.equal(f.document.querySelector('dialog'),null);assert.equal(f.editor._readerPreview,null);
  f.editor.openReaderPreview();f.editor.destroy();assert.equal(f.editor._readerPreview,null);
 }finally{if(f.editor.root)f.close();else f.dom.window.close();}
});

test('denied fullscreen keeps the usable reader preview and closing it releases fullscreen',domOptions,async()=>{
 const f=fixture();
 try{
  f.editor.openReaderPreview();const dialog=f.document.querySelector('dialog');
  f.document.documentElement.requestFullscreen=()=>Promise.reject(new Error('Blocked in iframe'));
  [...dialog.querySelectorAll('button')].find(b=>b.textContent==='Full screen').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(dialog.querySelector('[role="status"]').textContent,/still try the story/);
  assert.ok(dialog.querySelector('iframe'));
  let exits=0;Object.defineProperty(f.document,'fullscreenElement',{value:f.document.documentElement,configurable:true});
  dialog._ownsFullscreen=true;
  f.document.exitFullscreen=()=>{exits++;return Promise.resolve();};
  f.editor.closeReaderPreview();assert.equal(exits,1);assert.equal(f.document.querySelector('dialog'),null);
 }finally{f.close();}
});

test('reader fullscreen expands an eligible document, updates its control and leaves on close',domOptions,async()=>{
 const f=fixture();
 try{
  let current=null,requests=0,exits=0;
  Object.defineProperty(f.document,'fullscreenElement',{get:()=>current,configurable:true});
  f.document.documentElement.requestFullscreen=()=>{
   requests++;current=f.document.documentElement;
   f.document.dispatchEvent(new f.dom.window.Event('fullscreenchange'));
   return Promise.resolve();
  };
  f.document.exitFullscreen=()=>{
   exits++;current=null;f.document.dispatchEvent(new f.dom.window.Event('fullscreenchange'));
   return Promise.resolve();
  };
  f.editor.openReaderPreview();const dialog=f.document.querySelector('dialog');
  dialog.requestFullscreen=()=>{throw Error('A dialog is not fullscreen eligible');};
  const control=[...dialog.querySelectorAll('button')].find(b=>b.textContent==='Full screen');
  control.click();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests,1);assert.equal(current,f.document.documentElement);
  assert.equal(control.textContent,'Exit full screen');
  assert.equal(dialog.querySelector('[role="status"]').textContent,'');
  control.click();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(exits,1);assert.equal(control.textContent,'Full screen');
  control.click();await new Promise(resolve=>setImmediate(resolve));
  f.editor.closeReaderPreview();assert.equal(exits,2);assert.equal(current,null);
  f.editor.openReaderPreview();current=f.document.documentElement;
  f.editor.closeReaderPreview();assert.equal(exits,2,'keep fullscreen entered outside the reader');
 }finally{f.close();}
});


test('direct HTTPS image links can be added, previewed and saved without replacing the upload picker',domOptions,()=>{
 const f=fixture();
 try {
  const url='https://upload.wikimedia.org/wikipedia/commons/example/scene.jpg?width=800&quality=90';
  const field=f.document.querySelector('.fs-image-url-row input[type="url"]');
  const apply=f.document.querySelector('.fs-image-url-row button');
  assert.ok(field,'image link field');assert.ok(apply,'use image link control');
  assert.ok(f.document.querySelector('.fs-media input[type="file"]'),'existing file picker stays available');
  field.value=url;apply.click();
  assert.equal(f.stored().passages[0].image,url);
  assert.equal(f.document.querySelector('.fs-scene-image').getAttribute('src'),url);
  assert.equal(f.document.querySelector('.fs-image-url-row input').value,url);
  assert.equal(f.model.validate(f.stored()).some(x=>x.code==='image'),false);
  let downloaded;
  f.editor.download=(name,content)=>{downloaded={name,content};};
  f.editor.exportStory('html');
  assert.ok(downloaded);assert.ok(downloaded.content.includes(url),'published reader retains the exact image address');
  let warning='';
  f.editor.alert=message=>{warning=String(message);};
  f.document.querySelector('.fs-image-url-row input').value='javascript:alert(1)';
  f.document.querySelector('.fs-image-url-row button').click();
  assert.match(warning,/HTTPS/);
  assert.equal(f.stored().passages[0].image,url,'rejected URL does not replace the previous picture');
 } finally {f.close();}
});
