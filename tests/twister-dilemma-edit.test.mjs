import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {assembleHtml} from '../assembler/assemble.mjs';
import {loadChoices,composeWiki,checkShadowConflicts} from '../assembler/compose.mjs';

const root=new URL('../',import.meta.url),origin='https://twister-dilemmas.test';
const base='$:/plugins/huwiki/story-studio/',require=createRequire(import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const digest=value=>createHash('sha256').update(value).digest('hex');
const samples=[
 {slug:'returneringen',name:'De ekstra 5.000 kroner',english:'The Extra 5,000 Kroner',theme:'amber'},
 {slug:'vennen',name:'Min ven søger jobbet',english:'My Friend Wants the Job',theme:'teal'},
 {slug:'ulykken',name:'På vej til ulykken',english:'On the Way to the Accident',theme:'blue'},
 {slug:'robin-hood',name:'Robin Hood – pengenes pris',english:'Robin Hood – The Price of a Gift',theme:'amber'},
 {slug:'pillen',name:'Den sidste pille',english:'The Last Pill',theme:'teal'},
 {slug:'redningsbaaden',name:'Hvem bliver i båden?',english:'Who Stays in the Boat?',theme:'blue'},
 {slug:'laegen',name:'Den sjette patient',english:'The Sixth Patient',theme:'teal'},
 {slug:'dommeren',name:'Dommen og datteren',english:'The Verdict and the Daughter',theme:'amber'},
 {slug:'vagten',name:'Under vagtens tvang',english:'Under the Guard’s Coercion',theme:'blue'},
 {slug:'doedshjaelp',name:'Et ønske, et ansvar',english:'A Wish, a Responsibility',theme:'teal'}
].flatMap(sample=>['da','en'].map(language=>({
 ...sample,language,name:language==='en'?sample.english:sample.name,
 path:(language==='en'?'en/':'')+sample.slug,
 id:'dilemma-'+sample.slug+(language==='en'?'-en':''),
 edition:'twister-dilemma-'+sample.slug+(language==='en'?'-en':'')
})));

async function localFetch(location){
 const url=new URL(location);
 if(url.origin!==origin)return {ok:false,status:403};
 try{
  const source=await read('.'+url.pathname);
  return {ok:true,status:200,json:async()=>JSON.parse(source),text:async()=>source};
 }catch(error){return {ok:false,status:error.code==='ENOENT'?404:500};}
}
const choices=await loadChoices(origin+'/assembler/',localFetch);
const assemblies=new Map();
function assemble(sample,language=sample.language==='en'?'en-GB':'da-DK'){
 const key=sample.edition+':'+language;
 if(!assemblies.has(key))assemblies.set(key,composeWiki({choices,editionId:sample.edition,language},localFetch));
 return assemblies.get(key);
}
const tw=require('tiddlywiki').TiddlyWiki();
tw.boot.argv=['--output','.'];await new Promise(resolve=>tw.boot.boot(resolve));
const model={};
vm.runInNewContext(await read('plugins/story-studio/src/model.js'),{exports:model});
function wikiFor(tiddlers){const wiki=new tw.Wiki();wiki.addTiddlers(tiddlers);return wiki;}
function defaultEditor(wiki){
 const found=[];
 const walk=nodes=>{for(const node of nodes||[]){if(node.type==='forge-story-studio')found.push(node);walk(node.children);}};
 for(const title of tw.utils.parseStringArray(wiki.getTiddlerText('$:/DefaultTiddlers'))){
  assert.ok(wiki.getTiddler(title),'The default tiddler exists: '+title);
  walk(wiki.parseTiddler(title).tree);
 }
 assert.equal(found.length,1,'The wiki opens one writing studio directly');
 return found[0];
}
// Keep failure output readable: a lost illustration must not dump its base64.
function withoutArtwork(project){
 const result=plain(project);
 for(const scene of result.passages)delete scene.image;
 return result;
}
function artwork(project){return plain(project.passages.map(scene=>({id:scene.id,sha256:digest(scene.image)})));}
function assertProject(actual,expected){
 assert.deepEqual(withoutArtwork(actual),withoutArtwork(expected));
 assert.deepEqual(artwork(actual),artwork(expected),'All embedded artwork survives unchanged');
}

test('each classroom edit edition assembles the light Twister workspace with only its intended story in either UI language',async()=>{
 const light=await composeWiki({choices,editionId:'twister-let',language:'da-DK'},localFetch);
 const plugins=rows=>rows.filter(row=>row['plugin-type']).map(row=>row.title).sort();
 for(const sample of samples){
  const catalog=choices.editions.find(entry=>entry.id===sample.edition);
  assert.ok(catalog,sample.edition+' is available through the normal demo assembler');
  assert.equal(catalog.home.hidden,true);
  const manifest=JSON.parse(await read('editions/'+sample.edition+'/manifest.json'));
  assert.equal(manifest.name,'Twister · '+sample.name);
  const startup=JSON.parse(await read('editions/'+sample.edition+'/tiddlers/start.json'));
  assert.equal(startup.find(row=>row.title==='$:/SiteTitle').text,'Twister · '+sample.name);
  const original=model.normalize(JSON.parse(await read('stories/dilemmas/'+sample.path+'/project.json')));
  for(const language of sample.language==='en'?['en-GB']:['da-DK','en-GB']){
   const {tiddlers}=await assemble(sample,language),wiki=wikiFor(tiddlers);
   const stories=model.listStories(wiki);
   assert.equal(stories.length,1,'The main edition seed must not accompany the selected story');
   const project=model.fromWiki(wiki,stories[0].title);
   assert.equal(project.id,sample.id);assert.equal(project.title,sample.name);
   assert.equal(project.mode,'forge');assert.equal(project.language,sample.language);
   assert.equal(project.metadata.classroom,true);assert.equal(project.metadata.theme,sample.theme);
   assert.ok(/^data:image\/(?:png|jpeg|webp);base64,/.test(project.passages.find(scene=>scene.id===project.start).image));
   assertProject(project,original);
   assert.deepEqual(plain(model.validate(project).filter(issue=>issue.level==='error')),[]);
   assert.deepEqual(plugins(tiddlers),plugins(light.tiddlers),'The editing edition has the same small toolset as Twister Let');
   assert.equal(wiki.getTiddlerText('$:/language'),'$:/languages/'+language);
   assert.equal(wiki.getTiddlerText('$:/theme'),'$:/themes/huwiki/modern');
   const node=defaultEditor(wiki);
   assert.equal(node.attributes.story.value,sample.id);
   assert.notEqual(node.attributes.home?.value,'yes');assert.notEqual(node.attributes.library?.value,'yes');
   assert.doesNotThrow(()=>checkShadowConflicts(tiddlers,wiki.getTiddlerText('$:/theme')));
  }
 }
});

test('teacher and reader edit links open the corresponding language edition without downloading JSON',async()=>{
 const guides={da:await read('stories/dilemmas/vejledning.html'),en:await read('stories/dilemmas/en/guide.html')};
 for(const sample of samples){
  const guide=guides[sample.language];
  assert.doesNotMatch(guide,/href=["'][^"']*project\.json["']/i);
  assert.doesNotMatch(guide,/Hent redigerbart Twister-projekt/);
  const section=new RegExp('<details\\b[^>]*\\bid="'+sample.slug+'"[^>]*>([\\s\\S]*?)</details>').exec(guide);
  assert.ok(section,'The teacher guide contains '+sample.path);
  const links=[...section[1].matchAll(/<a\b([^>]*)>([^<]+)<\/a>/g)].filter(link=>{
   const href=/\bhref="([^"]+)"/.exec(link[1]);
   return href&&new URL(href[1].replaceAll('&amp;','&'),'https://forge.xn--mns-ula.dk').searchParams.get('edition')===sample.edition;
  });
  assert.equal(links.length,1,'Each story has one direct editing action');
  const [,attributes,label]=links[0];
  assert.match(label,sample.language==='en'?/^Edit .*in Twister$/:/^Redigér historien i Twister$/);
  assert.doesNotMatch(attributes,/\bdownload(?:\s|=|$)/i);
  const href=/\bhref="([^"]+)"/.exec(attributes);assert.ok(href);
  const url=new URL(href[1].replaceAll('&amp;','&'));
  assert.equal(url.origin,'https://forge.xn--mns-ula.dk');
  assert.equal(url.pathname,'/demo/');assert.equal(url.searchParams.get('edition'),sample.edition);
  assert.equal(url.searchParams.get('lang'),sample.language);
  assert.ok(choices.editions.some(entry=>entry.id===url.searchParams.get('edition')),'The edit link resolves to a registered edition');
  const reader=await read('stories/dilemmas/'+sample.path+'/index.html');
  assert.ok(reader.includes('href="'+href[1]+'">'+label+'</a>'),'The public reader offers the same editing destination');
 }
});

let JSDOM;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM}=require(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to verify editing, native wiki saving and reopening'};

function openEditor(html){
 const wiki=new tw.Wiki();wiki.addTiddlers(wiki.deserializeTiddlers('text/html',html));
 assert.ok(wiki.getTiddler('$:/core'),'The saved file contains TiddlyWiki itself');
 assert.ok(wiki.getTiddler('$:/plugins/huwiki/story-studio'),'The saved file contains the editor');
 wiki.readPluginInfo();wiki.registerPluginTiddlers('plugin');wiki.unpackPluginTiddlers();
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:origin}),document=dom.window.document;
 const host=Object.assign(Object.create(tw),{wiki,browser:true}),modules=new Map();
 function load(title){
  if(title.startsWith('$:/core/'))return tw.modules.execute(title);
  if(modules.has(title))return modules.get(title);
  // Load the editor and its dependencies from the assembled/saved wiki, so a
  // missing bundled module cannot be concealed by a source-file fallback.
  const source=wiki.getTiddlerText(title);assert.equal(typeof source,'string',title);
  const exports={};modules.set(title,exports);
  vm.runInNewContext(source,{exports,require:load,$tw:host,window:dom.window,document,console,setTimeout,clearTimeout,crypto:dom.window.crypto},{filename:title});
  return exports;
 }
 const Widget=load('$:/core/modules/widgets/widget.js').widget;
 host.rootWidget=new Widget({type:'widget',children:[]},{wiki,document});
 const nativeModel=load(base+'model.js'),Editor=load(base+'editor.js')['forge-story-studio'];
 const editor=new Editor(defaultEditor(wiki),{wiki,document,parentWidget:host.rootWidget});
 editor.render(document.body,null);
 const saves=[];
 host.rootWidget.addEventListener('tm-save-wiki',event=>{
  saves.push({template:event.param,html:wiki.renderTiddler('text/plain',event.param)});
 });
 function button(label,parent=document){
  const node=[...parent.querySelectorAll('button')].find(item=>item.textContent===label);
  assert.ok(node,'button '+label);return node;
 }
 function type(value){
  const field=document.querySelector('textarea[name="scene-text"]');assert.ok(field);
  field.focus();field.value=value;field.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
 }
 return {wiki,dom,document,editor,model:nativeModel,reader:load(base+'reader.js'),saves,button,type,
  stored:(title=editor.storyTitle)=>nativeModel.fromWiki(wiki,title),
  close(){editor.destroy();dom.window.close();}};
}

for(const sample of samples){
 test(sample.path+': edit, save the whole wiki, reopen and continue writing with artwork, branches and other stories intact',domOptions,async()=>{
  const tr=(da,en)=>sample.language==='en'?en:da;
  const {tiddlers}=await assemble(sample),html=assembleHtml(await read('core/empty.html'),tiddlers);
  const first=openEditor(html);let reopened;
  try{
   const original=first.stored(),start=original.passages.find(scene=>scene.id===original.start);
   assert.equal(first.editor.tab,'write');assert.equal(first.editor.sceneId,original.start);
   assert.equal(first.document.querySelector('.fs-tab[aria-current="page"]').textContent,tr('Skriv','Write'));
   assert.equal(first.document.querySelector('textarea[name="scene-text"]').value,start.text);
   const other=first.model.introProject('da');other.title='En anden historie i samme wiki';
   other.passages[0].text='Denne kladde og dens to valg skal bevares.';
   const otherTitle=first.model.saveProject(first.wiki,other),otherBefore=plain(first.stored(otherTitle));
   first.wiki.addTiddler({title:'Lærerens noter',text:'Gruppe 2 vil undersøge den anden vej.'});
   const edited=start.text+'\n\nKlassens eget spørgsmål: Hvad ville I ændre?';
   first.type(edited);
   assert.equal(first.stored().passages.find(scene=>scene.id===original.start).text,start.text,'The focused draft has not emitted change yet');
   first.document.querySelector('.fs-more-options').open=true;
   first.button(tr('Gem wiki','Save wiki'),first.document.querySelector('.fs-more-options')).click();
   assert.equal(first.saves.length,1);assert.equal(first.saves[0].template,'$:/core/save/all');
   assert.match(first.saves[0].html,/<!doctype html>/i,'The normal saver produces a complete HTML wiki');
   const expected=plain(original);expected.passages.find(scene=>scene.id===original.start).text=edited;
   assertProject(first.stored(),expected);

   reopened=openEditor(first.saves[0].html);
   assert.equal(reopened.editor.tab,'write');assert.equal(reopened.editor.sceneId,original.start);
   assert.equal(reopened.document.querySelector('textarea[name="scene-text"]').value,edited);
   assert.equal(reopened.model.listStories(reopened.wiki).length,2);
   assertProject(reopened.stored(),expected);assertProject(reopened.stored(otherTitle),otherBefore);
   assert.equal(reopened.wiki.getTiddlerText('Lærerens noter'),'Gruppe 2 vil undersøge den anden vej.');
   assert.equal(reopened.wiki.getTiddlerText('$:/theme'),'$:/themes/huwiki/modern');
   for(const plugin of tiddlers.filter(row=>row['plugin-type'])){
    assert.ok(reopened.wiki.getTiddler(plugin.title),'Saved wiki still includes '+plugin.title);
    assert.equal(digest(reopened.wiki.getTiddlerText(plugin.title)),digest(plugin.text),'The saver retains the complete package: '+plugin.title);
   }
   const session=reopened.reader.createSession(reopened.stored()),before=plain(session.snapshot());
   const routes=plain(session.choices());assert.equal(routes.length,4);
   session.choose(routes[0].id);assert.equal(session.scene().id,routes[0].target);
   session.back();assert.deepEqual(plain(session.snapshot()),before);
   session.choose(routes[1].id);assert.equal(session.scene().id,routes[1].target);
   assert.notEqual(routes[1].target,routes[0].target,'Going back still allows a different branch');

   reopened.button(tr('Prøv','Try')).click();
   const preview=reopened.document.querySelector('.fs-player-frame').srcdoc;
   const payload=/<script\b(?=[^>]*\bid="forge-story-data")[^>]*>([\s\S]*?)<\/script>/i.exec(preview);
   assert.ok(payload,'The restored wiki can still generate its reader directly');
   const published=JSON.parse(payload[1]);
   assert.equal(published.metadata.theme,sample.theme);assert.deepEqual(artwork(published),artwork(original));
   assert.equal(published.passages.find(scene=>scene.id===published.start).text,edited);
   reopened.button(tr('Skriv','Write')).click();
   const secondEdit=edited+'\nVi skrev videre efter at have åbnet den gemte wiki.';
   reopened.type(secondEdit);
   reopened.document.querySelector('.fs-more-options').open=true;
   reopened.button(tr('Gem wiki','Save wiki'),reopened.document.querySelector('.fs-more-options')).click();
   assert.equal(reopened.saves.length,1);assert.equal(reopened.saves[0].template,'$:/core/save/all');
   const finalWiki=wikiFor(reopened.wiki.deserializeTiddlers('text/html',reopened.saves[0].html));
   expected.passages.find(scene=>scene.id===original.start).text=secondEdit;
   assertProject(model.fromWiki(finalWiki,model.storyTitle(sample.id)),expected);
   assertProject(model.fromWiki(finalWiki,otherTitle),otherBefore);
  }finally{if(reopened)reopened.close();first.close();}
 });
}
