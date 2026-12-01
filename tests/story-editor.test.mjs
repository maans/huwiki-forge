import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const require=createRequire(import.meta.url),base='$:/plugins/huwiki/story-studio/';
const tw=require('tiddlywiki').TiddlyWiki();tw.boot.argv=['--output','.'];
await new Promise(resolve=>tw.boot.boot(resolve));
const sources=Object.fromEntries(await Promise.all(['model','interop','reader','publisher','preview','library','library-ui','editor'].map(async name=>[base+name+'.js',await readFile(new URL('../plugins/story-studio/src/'+name+'.js',import.meta.url),'utf8')])));
let JSDOM;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM}=require(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to run the real editor keyboard-save checks'};

function fixture(){
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://twister.test/'}),document=dom.window.document;
 const wiki=new tw.Wiki();
 for(const title of ['$:/core','$:/boot/boot.js','$:/boot/bootprefix.js']){
  const t=tw.wiki.getTiddler(title);if(t)wiki.addTiddler(t);
 }
 wiki.readPluginInfo();wiki.registerPluginTiddlers('plugin');wiki.unpackPluginTiddlers();
 wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});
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
 const editor=new Editor({type:'forge-story-studio',attributes:{}},{wiki,document,parentWidget:host.rootWidget});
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
