import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const require=createRequire(import.meta.url),read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const preview={};vm.runInNewContext(await read('plugins/story-studio/src/preview.js'),{exports:preview});
const formatRows=JSON.parse(JSON.parse(await read('plugins/story-formats/dist/plugin.json')).text).tiddlers;
let JSDOM,VirtualConsole;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM,VirtualConsole}=require(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE for opaque-origin runtime integration tests'};

test('preview preparation adds one early script without rewriting the publication or script literals',()=>{
 const original='<!DOCTYPE html><html><head><script>const text="<title>literal</title> and </body>";</script></head><body>Story</body></html>';
 const prepared=preview.prepare(original),start=prepared.indexOf('<script data-forge-preview-storage="1">'),end=prepared.indexOf('</script>',start)+9;
 assert.equal(start,'<!DOCTYPE html>'.length);
 assert.equal(prepared.slice(0,start)+prepared.slice(end),original);
 assert.match(preview.prepare('<html><body>No doctype</body></html>'),/^<script data-forge-preview-storage/);
 new vm.Script(prepared.slice(prepared.indexOf('>',start)+1,end-9));
 assert.doesNotMatch(original,/forge-preview-storage/);
});

function makeDom(html,options={}){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',error=>errors.push(error));
 const dom=new JSDOM(html,{url:options.url||'about:blank',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(window){
  window.scrollTo=()=>{};window.scroll=()=>{};
  window.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
  // SugarCube waits for a visible viewport; JSDOM has no layout engine.
  Object.defineProperty(window.HTMLElement.prototype,'clientWidth',{get(){return 1024;}});
  Object.defineProperty(window.HTMLElement.prototype,'clientHeight',{get(){return 768;}});
  options.beforeParse?.(window);
 }});
 dom.scriptErrors=errors;return dom;
}
async function until(predicate,label){
 for(let i=0;i<200;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,10));}
 throw Error('Timed out waiting for '+label);
}
function runtimeHtml(name,version){
 const format=JSON.parse(formatRows['$:/plugins/huwiki/story-formats/'+name+'/'+version].text);
 const data='<tw-storydata name="Preview fixture" startnode="1" creator="Forge" ifid="1B32176B-37A7-4F70-9944-F4B95CA0DF21" format="'+name+'" format-version="'+version+'" options="" hidden><style type="text/twine-css"></style><script type="text/twine-javascript"></script><tw-passagedata pid="1" name="Start" tags="">A beginning. [[Next]]</tw-passagedata><tw-passagedata pid="2" name="Next" tags="">An ending.</tw-passagedata></tw-storydata>';
 return format.source.replace(/\{\{(STORY_NAME|STORY_DATA)\}\}/g,(_,key)=>key==='STORY_NAME'?'Preview fixture':data);
}

test('opaque preview storage provides named keys, non-enumerable methods and independent storage areas',domOptions,()=>{
 const dom=makeDom(preview.prepare('<!doctype html><html><body></body></html>'));
 try{
  const {localStorage:local,sessionStorage:session}=dom.window;
  assert.equal(local.length,0);assert.deepEqual(Object.keys(local),[]);
  local.setItem('first',3);local.second='two';local.setItem('__proto__','safe');
  assert.equal(local.getItem('first'),'3');assert.equal(local.second,'two');assert.equal(local.getItem('__proto__'),'safe');
  assert.equal(local.length,3);assert.equal(local.key(0),'first');assert.equal(local.key(999),null);
  assert.deepEqual(Object.keys(local),['first','second','__proto__']);assert.equal(local.getItem('missing'),null);
  assert.equal(local.hasOwnProperty('first'),true);
  assert.equal(local.hasOwnProperty('missing'),false);
  assert.equal(session.length,0);session.setItem('separate','yes');assert.equal(local.getItem('separate'),null);
  delete local.second;assert.equal(local.getItem('second'),null);local.removeItem('first');assert.equal(local.length,1);
  local.clear();assert.deepEqual(Object.keys(local),[]);assert.equal(session.getItem('separate'),'yes');
  assert.equal(dom.scriptErrors.length,0);
 }finally{dom.window.close();}
});

test('available native browser storage is retained without clearing existing values',domOptions,()=>{
 let native;
 const dom=makeDom(preview.prepare('<!doctype html><html><body></body></html>'),{url:'https://forge-story.test/',beforeParse(window){native=window.localStorage;native.setItem('keep','existing');}});
 try{assert.equal(dom.window.localStorage,native);assert.equal(native.getItem('keep'),'existing');assert.deepEqual(Object.keys(native),['keep']);}
 finally{dom.window.close();}
});

test('the genuine SugarCube runtime starts, follows choices and goes back with an opaque origin',domOptions,async()=>{
 const original=runtimeHtml('SugarCube','2.37.3'),dom=makeDom(preview.prepare(original));
 try{
  const current=()=>dom.window.document.querySelector('#passages .passage:last-child');
  await until(()=>current()?.textContent.includes('A beginning.'),'SugarCube start');
  Array.from(current().querySelectorAll('a')).find(a=>a.textContent==='Next').click();
  await until(()=>current()?.textContent.includes('An ending.'),'SugarCube destination');
  dom.window.SugarCube.Engine.backward();
  await until(()=>current()?.textContent.includes('A beginning.'),'SugarCube back');
  assert.equal(dom.window.location.origin,'null');
  assert.equal(dom.window.document.querySelector('.error'),null);
  assert.equal(dom.scriptErrors.length,0,dom.scriptErrors.map(error=>error.message).join('\n'));
  assert.doesNotMatch(original,/forge-preview-storage/);
 }finally{dom.window.close();}
});

test('Harlowe and Chapbook start without storage failures in opaque preview documents',domOptions,async()=>{
 for(const [name,version,selector] of [['Harlowe','3.3.9','tw-passage'],['Chapbook','2.3.1','article']]){
  const dom=makeDom(preview.prepare(runtimeHtml(name,version)));
  try{
   // JSDOM does not run module scripts. Chapbook's bundled script has no module
   // imports/exports, so evaluate its unmodified text in this document's realm.
   if(name==='Chapbook')for(const script of dom.window.document.querySelectorAll('script[type="module"]'))dom.window.eval(script.textContent);
   const current=()=>dom.window.document.querySelector(selector);
   await until(()=>current()?.textContent.includes('A beginning.'),name+' start');
   Array.from(current().querySelectorAll('a,tw-link,passage-link')).find(link=>link.textContent==='Next').click();
   await until(()=>current()?.textContent.includes('An ending.'),name+' destination');
   assert.equal(dom.window.location.origin,'null');
   assert.equal(dom.window.document.querySelector('tw-error,.error'),null);
   assert.equal(dom.scriptErrors.length,0,dom.scriptErrors.map(error=>error.message).join('\n'));
  }finally{dom.window.close();}
 }
});
