import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readExample,loadModules} from '../scripts/import-twine-examples.mjs';

const root=new URL('../',import.meta.url),fixture=new URL('fixtures/twine-examples/quack-of-duckness/',root);
const originalBytes=await readFile(new URL('original.html',fixture)),originalHtml=originalBytes.toString('utf8');
const provenance=JSON.parse(await readFile(new URL('provenance.json',fixture),'utf8'));
const runtimeNotice=await readFile(new URL('Harlowe-LICENSE.txt',fixture),'utf8');
const storedText=await readFile(new URL('editions/twister-quack/tiddlers/story.json',root),'utf8'),stored=JSON.parse(storedText);
const {model,interop,publisher}=await loadModules();
const plain=value=>JSON.parse(JSON.stringify(value));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const map=new Map(stored.map(fields=>[fields.title,{fields}]));
const wiki={getTiddler:title=>map.get(title),each:fn=>map.forEach((value,key)=>fn(value,key))};
const project=model.fromWiki(wiki,model.storyTitle(provenance.id));

test('Quack is a pinned, credited real Harlowe story stored as independently editable tiddlers',async()=>{
 assert.equal(hash(originalBytes),provenance.source.sha256);
 assert.equal(originalBytes.length,provenance.source.bytes);
 assert.equal(hash(await readFile(new URL('Harlowe-LICENSE.txt',fixture))),provenance.runtime.licenseSha256);
 assert.equal(provenance.license.identifier,'LicenseRef-Public-Domain');
 assert.equal(provenance.license.url,'https://twine2.neocities.org/#introduction_example-stories');
 assert.match(provenance.license.declaration,/prose and Harlowe code.*entirely public domain/);
 assert.deepEqual(provenance.adaptations,[]);
 assert.equal(project.id,'33F6E26B-7ACB-4A44-8212-4DF5E247AFCE');
 assert.equal(project.author,'Leon Arnott');assert.equal(project.language,'en');
 assert.equal(project.mode,'twine');assert.equal(project.format,'Harlowe');assert.equal(project.formatVersion,'3.2.2');
 assert.equal(project.passages.length,8);assert.equal(stored.length,9);
 assert.equal(project.metadata.ifid,provenance.id);
 assert.deepEqual(plain(project.metadata.example),provenance);
 assert.equal(project.passages.find(p=>p.id===project.start).name,'Start');
 assert.ok(project.passages.find(p=>p.name==='Footer').tags.includes('footer'));
 assert.deepEqual(plain(model.validate(project).filter(issue=>issue.level==='error')),[]);
 for(const tiddler of stored)for(const value of Object.values(tiddler))assert.equal(typeof value,'string');
 const span=interop.locateStoryData(originalHtml);
 assert.equal(project.metadata.htmlTemplate.replace(interop.TEMPLATE_MARKER,span.html),originalHtml,
  'the saved runtime is exactly the original document outside its editable storydata');
});

let JSDOM,VirtualConsole;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM,VirtualConsole}=createRequire(import.meta.url)(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to run inert import and real Harlowe integration checks'};

function makeDom(html,{execute=false}={}){
 const errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error.message));
 const dom=new JSDOM(html,{url:'https://twister-quack.test/',runScripts:execute?'dangerously':undefined,pretendToBeVisual:true,virtualConsole,
  beforeParse(window){window.scroll=()=>{};window.scrollTo=()=>{};window.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});}});
 dom.scriptErrors=errors;return dom;
}
async function until(predicate,description){
 for(let i=0;i<200;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,10));}
 throw Error('Timed out waiting for '+description);
}
function passage(document){return Array.from(document.querySelectorAll('tw-passage')).at(-1);}
function link(document,label){return Array.from(passage(document)?.querySelectorAll('tw-link')||[]).find(element=>element.textContent.trim()===label);}
async function click(document,label){
 await until(()=>link(document,label),'link '+label);
 link(document,label).click();
}

test('Quack rebuild is deterministic and inert, preserving every passage, tag, position and author code',domOptions,async()=>{
 const host=makeDom('<!doctype html><html></html>');
 try{
  const first=await readExample('quack-of-duckness',{DOMParserClass:host.window.DOMParser});
  const second=await readExample('quack-of-duckness',{DOMParserClass:host.window.DOMParser});
  assert.equal(first.serialized,storedText);assert.equal(second.serialized,first.serialized);
  assert.deepEqual(plain(first.warnings),[]);
  const sourceDoc=new host.window.DOMParser().parseFromString(originalHtml,'text/html');
  for(const node of sourceDoc.querySelectorAll('tw-passagedata')){
   const scene=first.project.passages.find(p=>p.name===node.getAttribute('name'));assert.ok(scene);
   assert.equal(scene.text,node.textContent);
   assert.deepEqual(plain(scene.tags),(node.getAttribute('tags')||'').trim().split(/\s+/).filter(Boolean));
   if(node.hasAttribute('position'))assert.equal(scene.metadata.position,node.getAttribute('position'));
  }
  assert.equal(first.project.script,sourceDoc.querySelector('script[type="text/twine-javascript"]').textContent);
  assert.equal(first.project.stylesheet,sourceDoc.querySelector('style[type="text/twine-css"]').textContent);
  const canary=originalHtml+'<script>window.FORGE_IMPORT_CANARY=true;</script>';
  interop.parseTwineHtml(canary,host.window.DOMParser);
  assert.equal(host.window.FORGE_IMPORT_CANARY,undefined);
  assert.equal(host.window.document.querySelector('tw-story'),null);
  assert.deepEqual(host.scriptErrors,[]);
 }finally{host.window.close();}
});

test('Quack republishes with the original 3.2.2 runtime and can be imported again without source loss',domOptions,()=>{
 const output=publisher.publish(project,wiki),host=makeDom('<!doctype html><html></html>');
 try{
  const span=interop.locateStoryData(output);
  assert.equal(output.slice(0,span.start)+interop.TEMPLATE_MARKER+output.slice(span.end),project.metadata.htmlTemplate);
  const restored=interop.parseTwineHtml(output,host.window.DOMParser).project;
  assert.equal(restored.format,'Harlowe');assert.equal(restored.formatVersion,'3.2.2');
  assert.equal(restored.metadata.ifid,provenance.id);
  assert.equal(restored.metadata.storyData['forge-example-notices'].runtime.license,'Zlib');
  assert.equal(restored.metadata.storyData['forge-example-notices'].runtime.notice,runtimeNotice,'the complete original engine notice survives standalone export and reimport');
  assert.match(output,/This notice may not be removed or altered/,'the engine notice accompanies standalone publication');
  const source=story=>plain(story.passages.map(p=>({name:p.name,text:p.text,tags:p.tags,x:p.x,y:p.y,metadata:p.metadata})));
  assert.deepEqual(source(restored),source(project));
  assert.equal(restored.script,project.script);assert.equal(restored.stylesheet,project.stylesheet);
  assert.deepEqual(Array.from(new host.window.DOMParser().parseFromString(output,'text/html').querySelectorAll('script[src],link[rel="stylesheet"][href],img[src]')).map(n=>n.getAttribute('src')||n.getAttribute('href')),[]);
 }finally{host.window.close();}
});

for(const ending of ['BAD ENDING','GOOD ENDING'])test('the real imported Harlowe engine reaches '+ending,domOptions,async()=>{
 const dom=makeDom(publisher.publish(project,wiki),{execute:true});
 try{
  const {document}=dom.window;
  await click(document,'Begin game');
  await click(document,'pond');
  if(ending==='GOOD ENDING'){
   await click(document,'shallows');
   await click(document,'Moult');
   await until(()=>passage(document)?.textContent.includes('Three of your feathers just fell out'),'the original variable-changing reveal');
   await click(document,'Return to the pond');
  }
  await click(document,'depths of the pond');
  await until(()=>Array.from(passage(document)?.querySelectorAll('h2')||[]).some(h=>h.textContent.trim()===ending),ending);
  assert.equal(passage(document).querySelector('h2').textContent.trim(),ending);
  assert.equal(document.querySelectorAll('tw-error').length,0,'the original macros execute without Harlowe errors');
  assert.deepEqual(dom.scriptErrors,[]);
 }finally{dom.window.close();}
});
