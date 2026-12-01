import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {readExample,loadModules} from '../scripts/import-twine-examples.mjs';

const require=createRequire(import.meta.url),root=new URL('../',import.meta.url);
const fixture='fixtures/twine-examples/histoire-de-couloirs/';
const read=path=>readFile(new URL(path,root),'utf8');
const hash=value=>createHash('sha256').update(value).digest('hex');
const escape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const provenance=JSON.parse(await read(fixture+'provenance.json'));
let JSDOM,VirtualConsole;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM,VirtualConsole}=require(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE for actual imported SugarCube story checks'};

test('Couloirs pins licensed originals and removes exactly one photo element',async()=>{
 const original=await read(fixture+'original.html'),prepared=await read(fixture+'prepared.html');
 assert.equal(hash(original),provenance.source.sha256);
 assert.equal(hash(prepared),provenance.inputSha256);
 for(const source of provenance.originals)assert.equal(hash(await read(fixture+source.file)),source.sha256,source.file);
 assert.equal(provenance.source.commit,'9a1820c1030a322924d144225b48ba9969d307c2');
 assert.equal(provenance.license.identifier,'CC0-1.0');
 assert.match(await read(fixture+provenance.license.declarationFile),/story texts, Twee source, CSS, JavaScript and build scripts/);
 assert.match(await read(fixture+provenance.license.file),/CC0 1\.0 Universal/);
 const [adaptation]=provenance.adaptations,escaped=escape(adaptation.removed);
 assert.equal(provenance.adaptations.length,1);assert.equal(adaptation.passage,'droite');
 assert.equal(original.split(escaped).length-1,1);
 assert.equal(prepared,original.replace(escaped,''));
 assert.doesNotMatch(prepared,/door_input_house_entrance\.jpg/);
 assert.equal(hash(await read(fixture+provenance.runtimeLicense.file)),provenance.runtimeLicense.sha256);
});

test('the actual Couloirs import preserves French prose, stylesheet, script, IFID and original runtime',domOptions,async()=>{
 const parser=new JSDOM('<!doctype html><html></html>');
 try{
  const {model,interop,publisher}=await loadModules();
  const example=await readExample('histoire-de-couloirs',{DOMParserClass:parser.window.DOMParser});
  const p=example.project;
  assert.equal(p.id,provenance.id);assert.equal(p.metadata.ifid,provenance.id);
  assert.equal(p.language,'fr');assert.equal(p.author,'lightlogic');assert.equal(p.mode,'twine');
  assert.equal(p.format,'SugarCube');assert.equal(p.formatVersion,'2.37.3');
  assert.equal(p.passages.length,4);assert.deepEqual(Array.from(p.passages,s=>s.name),['Start','droite','gauche','piece2']);
  const source=interop.parseTwee(await read(fixture+'upstream/story.twee')+'\n'+await read(fixture+'upstream/chap-couloirs.twee')).project;
  for(const scene of p.passages){
   const original=source.passages.find(s=>s.name===scene.name);
   const expected=scene.name==='droite'?original.text.replace(provenance.adaptations[0].removed,''):original.text;
   assert.equal(scene.text,expected,scene.name);assert.equal(scene.choices.length,0);
  }
  assert.equal(p.script,(await read(fixture+'upstream/01-config.js')).trimEnd());
  assert.equal(p.stylesheet,(await read(fixture+'upstream/story.css')).trimEnd());
  assert.equal(example.serialized,await read('editions/twister-couloirs/tiddlers/story.json'));
  assert.equal(example.serialized,(await readExample('histoire-de-couloirs',{DOMParserClass:parser.window.DOMParser})).serialized);
  assert.equal(model.validate(p).filter(issue=>issue.level==='error').length,0);

  const published=publisher.publishTwine(p,null),oldSpan=interop.locateStoryData(example.inputHtml),newSpan=interop.locateStoryData(published);
  assert.equal(published.slice(0,newSpan.start),example.inputHtml.slice(0,oldSpan.start));
  assert.equal(published.slice(newSpan.end),example.inputHtml.slice(oldSpan.end));
  assert.doesNotMatch(published,/forge-preview-storage/);
  const restored=interop.parseTwineHtml(published,parser.window.DOMParser).project;
  assert.equal(restored.language,'fr');assert.equal(restored.metadata.ifid,p.metadata.ifid);
  assert.deepEqual(Array.from(restored.passages,s=>[s.name,s.text]),Array.from(p.passages,s=>[s.name,s.text]));
  const twee=interop.parseTwee(interop.exportTwee(p)).project;
  assert.equal(twee.language,'fr');assert.equal(twee.metadata.ifid,p.metadata.ifid);
  assert.equal(twee.script,p.script);assert.equal(twee.stylesheet,p.stylesheet);
 }finally{parser.window.close();}
});

async function until(predicate,label){
 for(let i=0;i<200;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,10));}
 throw Error('Timed out waiting for '+label);
}
function playHtml(html,opaque){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',error=>errors.push(error));
 const dom=new JSDOM(html,{url:opaque?'about:blank':'https://couloirs.example/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(window){
  window.scrollTo=()=>{};window.scroll=()=>{};
  window.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
  // SugarCube waits for a visible viewport; JSDOM deliberately has no layout.
  Object.defineProperty(window.HTMLElement.prototype,'clientWidth',{get(){return 1024;}});
  Object.defineProperty(window.HTMLElement.prototype,'clientHeight',{get(){return 768;}});
 }});
 dom.scriptErrors=errors;return dom;
}

test('both original Couloirs routes reach FIN in genuine SugarCube, standalone and opaque preview',domOptions,async()=>{
 const parser=new JSDOM('<!doctype html><html></html>'),preview={};
 try{
  vm.runInNewContext(await read('plugins/story-studio/src/preview.js'),{exports:preview});
  const {interop,publisher}=await loadModules();
  const {project}=await readExample('histoire-de-couloirs',{DOMParserClass:parser.window.DOMParser});
  const published=publisher.publishTwine(project,null);
  // Exercise an actual publish -> import -> publish cycle before the player.
  const restored=interop.parseTwineHtml(published,parser.window.DOMParser).project;
  const html=publisher.publishTwine(restored,null);
  for(const opaque of [false,true])for(const direction of ['gauche','droite']){
   const dom=playHtml(opaque?preview.prepare(html):html,opaque);
   try{
    const current=()=>dom.window.document.querySelector('#passages .passage:last-child');
    await until(()=>current()?.textContent.includes('Vous êtes face à deux portes.'),'Couloirs start');
    assert.equal(dom.window.SugarCube.Engine.isIdle(),true);
    assert.equal(dom.window.document.getElementById('ui-bar'),null,'original UIBar.destroy() runs only inside the player');
    current().querySelector('a[data-passage="'+direction+'"]').click();
    await until(()=>dom.window.SugarCube.State.passage===direction,direction);
    assert.equal(current().querySelector('img'),null);
    current().querySelector('a[data-passage="piece2"]').click();
    await until(()=>dom.window.SugarCube.State.passage==='piece2','Couloirs ending');
    assert.match(current().textContent,/FIN\./);assert.match(current().textContent,/machine à popcorn/);
    assert.equal(current().querySelector('a[data-passage]'),null);
    dom.window.SugarCube.Engine.backward();
    await until(()=>dom.window.SugarCube.State.passage===direction,'engine history after '+direction);
    assert.equal(dom.window.document.querySelector('.error'),null);
    assert.equal(dom.scriptErrors.length,0,dom.scriptErrors.map(error=>error.message).join('\n'));
    assert.equal(dom.window.location.origin,opaque?'null':'https://couloirs.example');
   }finally{dom.window.close();}
  }
 }finally{parser.window.close();}
});
