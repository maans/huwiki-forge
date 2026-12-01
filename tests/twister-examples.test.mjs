import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {loadEdition,assembleHtml} from '../assembler/assemble.mjs';
import {loadChoices,composeWiki,checkShadowConflicts} from '../assembler/compose.mjs';

const root=new URL('../',import.meta.url),origin='https://twister-examples.test';
const read=path=>readFile(new URL(path,root),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
async function localFetch(location){
 const url=new URL(location);
 if(url.origin!==origin)return {ok:false,status:403};
 try{const source=await read('.'+url.pathname);return {ok:true,status:200,json:async()=>JSON.parse(source),text:async()=>source};}
 catch(error){return {ok:false,status:error.code==='ENOENT'?404:500};}
}
const model={},interop={};
vm.runInNewContext(await read('plugins/story-studio/src/model.js'),{exports:model});
vm.runInNewContext(await read('plugins/story-studio/src/interop.js'),{exports:interop,require:()=>model});
const tw=createRequire(import.meta.url)('tiddlywiki').TiddlyWiki();
tw.boot.argv=['--output','.'];await new Promise(resolve=>tw.boot.boot(resolve));
function wikiFor(tiddlers){const wiki=new tw.Wiki();wiki.addTiddlers(tiddlers);return wiki;}
const samples=[
 {edition:'twister-quack',id:'33F6E26B-7ACB-4A44-8212-4DF5E247AFCE',name:'Quack of Duckness',language:'en',format:'Harlowe',version:'3.2.2'},
 {edition:'twister-couloirs',id:'91E5935C-6CD5-4D34-9E54-293F5412C6BC',name:'Histoire de couloirs',language:'fr',format:'SugarCube',version:'2.37.3'}
];

test('each imported example assembles as a separate editable wiki in either UI language',async()=>{
 const choices=await loadChoices(origin+'/assembler/',localFetch),core=await read('core/empty.html');
 for(const sample of samples){
  const entry=choices.editions.find(e=>e.id===sample.edition);
  assert.ok(entry,sample.edition+' is available through the existing assembler');
  const catalog=JSON.parse(await read('catalog/editions.json')).editions.find(e=>e.id===sample.edition);
  assert.equal(catalog.home.hidden,true,'sample editions are linked from the gallery');
  for(const language of ['da-DK','en-GB']){
   const {tiddlers}=await composeWiki({choices,editionId:sample.edition,language},localFetch);
   const wiki=wikiFor(tiddlers),stories=model.listStories(wiki);
   assert.equal(stories.length,1,'sample content does not also load the main edition seed');
   const project=model.fromWiki(wiki,stories[0].title);
   assert.equal(project.id,sample.id);assert.equal(project.title,sample.name);
   assert.equal(project.language,sample.language,'changing UI language does not relabel the story');
   assert.equal(project.mode,'twine');assert.equal(project.format,sample.format);assert.equal(project.formatVersion,sample.version);
   assert.ok(project.metadata.htmlTemplate.includes('__FORGE_TWINE_STORY_DATA__'));
   assert.deepEqual(plain(model.validate(project).filter(issue=>issue.level==='error')),[]);
   assert.equal(wiki.getTiddlerText('$:/language'),'$:/languages/'+language);
   assert.ok(wiki.getTiddler('Twister · Twine-eksempler'));
   assert.doesNotThrow(()=>checkShadowConflicts(tiddlers,wiki.getTiddlerText('$:/theme')));
   const defaults=tw.utils.parseStringArray(wiki.getTiddlerText('$:/DefaultTiddlers'));
   assert.ok(defaults.some(title=>wiki.getTiddlerText(title,'').includes(sample.id)),'the chosen story opens directly');
   assert.ok(assembleHtml(core,tiddlers).includes(sample.id));
   assert.equal(interop.parseTwee(interop.exportTwee(project)).project.language,sample.language);
  }
 }
});

test('both imported stories can coexist with native stories and saving one leaves the others intact',async()=>{
 const {tiddlers}=await loadEdition(origin+'/editions/twister/manifest.json',localFetch);
 const rows=(await Promise.all(samples.map(s=>read('editions/'+s.edition+'/tiddlers/story.json')))).flatMap(source=>JSON.parse(source));
 const wiki=wikiFor(tiddlers.concat(rows)),stories=model.listStories(wiki);
 assert.equal(stories.length,4,'two native stories and two imported stories remain independent');
 const projects=stories.map(s=>model.fromWiki(wiki,s.title));
 assert.equal(new Set(projects.map(p=>p.id)).size,4);
 const selected=projects.find(p=>p.id===samples[0].id),before=new Map(projects.filter(p=>p.id!==selected.id).map(p=>[p.id,plain(p)]));
 selected.passages[0].text+='\nAn edit inside this example wiki.';
 model.saveProject(wiki,selected);
 assert.match(model.fromWiki(wiki,model.storyTitle(selected.id)).passages[0].text,/An edit inside this example wiki/);
 for(const [id,project] of before)assert.deepEqual(plain(model.fromWiki(wiki,model.storyTitle(id))),project);
 const sceneTitles=projects.flatMap(p=>p.passages.map(s=>model.sceneTitle(p.id,s.id)));
 assert.equal(new Set(sceneTitles).size,sceneTitles.length,'passage names in different stories never share storage titles');
});
