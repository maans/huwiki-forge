import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const require=createRequire(import.meta.url),root=new URL('../',import.meta.url),base='$:/plugins/huwiki/story-studio/';
const read=path=>readFile(new URL(path,root),'utf8');
const packages=Object.fromEntries(await Promise.all(['story-studio','story-formats','site-publisher','slideshow','pasteup','musical','abc','cutout'].map(async name=>[name,JSON.parse(await read('plugins/'+name+'/dist/plugin.json'))])));
const tw=require('tiddlywiki').TiddlyWiki();tw.boot.argv=['--output','.'];
await new Promise(resolve=>tw.boot.boot(resolve));
let JSDOM,VirtualConsole;
if(process.env.FORGE_STORY_DOM_MODULE)({JSDOM,VirtualConsole}=require(process.env.FORGE_STORY_DOM_MODULE));
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to run the real DOM publication checks'};
const plain=value=>JSON.parse(JSON.stringify(value));

function fixture(extra=[]){
 const wiki=new tw.Wiki();
 for(const name of ['$:/core','$:/boot/boot.js','$:/boot/bootprefix.js']){
  const t=tw.wiki.getTiddler(name);if(t)wiki.addTiddler(t);
 }
 for(const name of ['story-studio','story-formats','site-publisher',...extra])wiki.addTiddler(packages[name]);
 wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'});
 wiki.readPluginInfo();wiki.registerPluginTiddlers('plugin');wiki.unpackPluginTiddlers();
 const dom=JSDOM?new JSDOM('<!doctype html><html></html>'):null;
 const document=dom?.window.document||{documentElement:{lang:'en'},createElement:()=>({innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]})};
 const window=dom?.window||{},host=Object.assign(Object.create(tw),{wiki}),modules=new Map();
 function load(title){
  if(modules.has(title))return modules.get(title);
  const t=wiki.getTiddler(title);if(!t||t.fields.type!=='application/javascript')throw Error('Missing fixture module: '+title);
  const exports={};modules.set(title,exports);
  vm.runInNewContext(t.fields.text,{exports,require:load,$tw:host,window,document,navigator:{language:'en'},console},{filename:title});
  return exports;
 }
 return {wiki,host,window,dom,load,model:load(base+'model.js'),interop:load(base+'interop.js'),publisher:load(base+'publisher.js'),close(){dom?.window.close();}};
}
function jsonBlock(html,id){
 const expression=new RegExp('<script\\b(?=[^>]*\\bid="'+id+'")[^>]*>([\\s\\S]*?)<\\/script>','i');
 const match=expression.exec(html);assert.ok(match,'Missing '+id);return JSON.parse(match[1]);
}
function imported(f,name,version,title='A story & its choices'){
 return f.interop.parseTwee(':: StoryTitle\n'+title+'\n\n:: StoryData\n'+JSON.stringify({format:name,'format-version':version,start:'Start'})+'\n\n:: Start\nA beginning. [[Next]]\n\n:: Next\nAn ending.\n').project;
}

test('all three genuine runtimes compile from actual plugin shadows with exact data and licenses',domOptions,()=>{
 const f=fixture();
 try{
  assert.equal(f.wiki.tiddlerExists('$:/plugins/huwiki/story-formats/Harlowe/3.3.9'),false);
  assert.equal(f.publisher.formats(f.wiki).length,3);
  for(const [name,version,license] of [['Harlowe','3.3.9','Zlib'],['SugarCube','2.37.3','BSD-2-Clause'],['Chapbook','2.3.1','MIT']]){
   const p=imported(f,name,version),before=JSON.stringify(p),html=f.publisher.publishTwine(p,f.wiki);
   const doc=new f.window.DOMParser().parseFromString(html,'text/html'),data=doc.querySelector('tw-storydata');
   assert.equal(doc.querySelectorAll('tw-storydata').length,1);
   assert.equal(doc.title,p.title);assert.equal(data.getAttribute('format'),name);assert.equal(data.getAttribute('format-version'),version);
   assert.equal(data.querySelector('tw-passagedata[name="Start"]').textContent,p.passages[0].text);
   const notice=jsonBlock(html,'forge-story-format-license');assert.equal(notice.license,license);assert.match(notice.notice,/Copyright/);
   for(const script of doc.querySelectorAll('script'))if(['','text/javascript','module'].includes(script.type))new vm.Script(script.textContent,{filename:name+' compiled runtime'});
   const roundtrip=f.interop.parseTwineHtml(html,f.window.DOMParser).project;
   assert.equal(roundtrip.format,name);assert.equal(roundtrip.formatVersion,version);assert.equal(roundtrip.passages[0].text,p.passages[0].text);
   roundtrip.passages[0].text='Edited inside Forge. [[Next]]';
   const republished=f.publisher.publishTwine(roundtrip,f.wiki);
   assert.match(republished,/Edited inside Forge/);assert.deepEqual(jsonBlock(republished,'forge-story-format-license'),notice);
   assert.equal(JSON.stringify(p),before);
  }
 }finally{f.close();}
});

test('template-shaped title text is never interpreted as a second template replacement',domOptions,()=>{
 const f=fixture();
 try{
  for(const [name,version] of [['Harlowe','3.3.9'],['SugarCube','2.37.3'],['Chapbook','2.3.1']]){
   const p=imported(f,name,version,'Literal {{STORY_DATA}} and {{STORY_NAME}}'),html=f.publisher.publishTwine(p,f.wiki);
   const doc=new f.window.DOMParser().parseFromString(html,'text/html');
   assert.equal(doc.title,p.title);
   assert.equal(f.interop.parseTwineHtml(html,f.window.DOMParser).project.title,p.title);
  }
 }finally{f.close();}
});

test('an imported custom runtime keeps script strings, license bytes and its exact outer template',domOptions,()=>{
 const f=fixture();
 try{
  const script='<script>const text="<title>Runtime title string</title> and </body>"; window.IMPORT_CANARY=true;</script>';
  const source='<!doctype html><html><head>'+script+'<title>Original</title></head><body><!-- Original license notice --><tw-storydata name="Imported" format="Custom" format-version="5" ifid="X" startnode="1"><tw-passagedata pid="1" name="Start">Begin</tw-passagedata></tw-storydata></body></html>';
  const p=f.interop.parseTwineHtml(source,f.window.DOMParser).project;
  assert.equal(f.window.IMPORT_CANARY,undefined);
  p.title='Edited story';p.passages[0].text='Updated passage';
  const output=f.publisher.publishTwine(p,f.wiki),span=f.interop.locateStoryData(output),original=f.interop.locateStoryData(source);
  assert.equal(output.slice(0,span.start),source.slice(0,original.start));
  assert.equal(output.slice(span.end),source.slice(original.end));
  assert.ok(output.includes(script));assert.match(output,/Original license notice/);assert.match(span.html,/Updated passage/);
  assert.equal(f.window.IMPORT_CANARY,undefined);
 }finally{f.close();}
});

test('real WikiText media rejects private direct and dynamic reads without leaking a warmed filter cache',()=>{
 const f=fixture();
 try{
  f.wiki.addTiddlers([{title:'Public',tags:['PublicationFixture'],text:'PUBLIC_CONTENT'},{title:'Secret',tags:['PublicationFixture'],private:'yes',text:'PRIVATE_CONTENT'}]);
  assert.ok(f.wiki.filterTiddlers('[tag[PublicationFixture]get[text]]').includes('PRIVATE_CONTENT'));
  const p=f.model.newProject('Dependency checks','en');p.passages[0].source={type:'tiddler',title:'Article'};
  for(const text of ['{{Secret}}','{{{ [[Secret]get[text]] }}}']){
   f.wiki.addTiddler({title:'Article',text});
   assert.throws(()=>f.publisher.prepareProject(p,f.wiki),/dependency is private/);
   assert.equal(f.host.wiki,f.wiki);
  }
  f.wiki.addTiddler({title:'Article',text:'<$list filter="[tag[PublicationFixture]get[text]]"><$text text=<<currentTiddler>>/></$list>'});
  const html=f.publisher.prepareProject(p,f.wiki).passages[0].mediaHtml;
  assert.match(html,/PUBLIC_CONTENT/);assert.doesNotMatch(html,/PRIVATE_CONTENT/);
  assert.ok(f.wiki.filterTiddlers('[tag[PublicationFixture]get[text]]').includes('PRIVATE_CONTENT'),'the author wiki and its filter results remain intact');
 }finally{f.close();}
});

test('native source scenes compile once per source and remain playable after standalone HTML reimport',domOptions,()=>{
 const f=fixture();let play;
 try{
  f.wiki.addTiddler({title:'Article',text:'!! Embedded heading\nPublic article text'});
  const p=f.model.newProject('Media journey','en'),end=f.model.newPassage('Ending');end.ending=true;
  p.passages.push(end);p.passages[0].source={type:'tiddler',title:'Article'};end.source={type:'tiddler',title:'Article'};
  p.passages[0].choices=[{id:'next',label:'Continue',target:end.id,condition:null,effects:[]}];
  const before=JSON.stringify(p),adapter=f.load(base+'site-adapter.js'),original=adapter.buildSite;let calls=0;
  adapter.buildSite=function(...args){calls++;return original(...args);};
  const output=f.publisher.publish(p,f.wiki),data=jsonBlock(output,'forge-story-data');
  assert.equal(calls,1);assert.equal(data.passages[0].mediaHtml,data.passages[1].mediaHtml);assert.match(data.passages[0].mediaHtml,/Embedded heading/);
  assert.equal(data.passages[0].source,undefined);assert.equal(JSON.stringify(p),before);
  const restored=f.interop.parseTwineHtml(output,f.window.DOMParser).project;
  f.wiki.deleteTiddler('Article');
  assert.equal(f.publisher.prepareProject(restored,f.wiki).passages[0].mediaHtml,data.passages[0].mediaHtml);
  const vc=new VirtualConsole();
  play=new JSDOM(output,{runScripts:'dangerously',url:'about:blank',pretendToBeVisual:true,virtualConsole:vc,beforeParse(window){window.scrollTo=()=>{};}});
  const doc=play.window.document,frame=doc.querySelector('iframe.scene-media');
  assert.ok(frame);assert.match(frame.getAttribute('sandbox'),/allow-scripts/);assert.doesNotMatch(frame.getAttribute('sandbox'),/allow-same-origin|allow-top-navigation/);
  doc.getElementById('bookmark').click();assert.match(doc.getElementById('reader-status').textContent,/cannot save/);
  doc.querySelector('.choice').click();assert.equal(frame.isConnected,false);assert.equal(doc.querySelector('#story h1').textContent,'Ending');
 }finally{play?.window.close();f.close();}
});

test('an actual Slideshow deck compiles with its original exporter and excludes presenter notes',domOptions,()=>{
 const f=fixture(['slideshow','pasteup']);
 try{
  f.load('$:/plugins/huwiki/slideshow/package.js').startup();f.load('$:/plugins/huwiki/slideshow/site.js').startup();
  const deck={schema:3,name:'Fixture deck',theme:'paper',slides:[{title:'Slide A',notes:'PRIVATE_PRESENTER_NOTES'}]};
  f.wiki.addTiddlers([{title:'Deck',type:'application/json',tags:['HUWiki-Præsentation'],list:['Slide A'],text:JSON.stringify(deck)},{title:'Slide A',text:'A genuine slide.'}]);
  const p=f.model.newProject('Deck scene','en');p.passages[0].source={type:'slideshow',title:'Deck'};
  const before=f.wiki.getTiddlerText('Deck'),prepared=f.publisher.prepareProject(p,f.wiki),html=prepared.passages[0].mediaHtml;
  assert.match(html,/huwiki-interactive-site/);assert.match(html,/\$:\/boot\/boot.js/);assert.match(html,/A genuine slide/);assert.doesNotMatch(html,/PRIVATE_PRESENTER_NOTES/);
  assert.equal(f.wiki.getTiddlerText('Deck'),before);
  f.wiki.addTiddler(new tw.Tiddler(f.wiki.getTiddler('Slide A'),{private:'yes'}));
  assert.throws(()=>f.publisher.prepareProject(p,f.wiki),/private content/);
 }finally{f.close();}
});

test('an actual AniMus production bundles its child scene and recorded audio through the new adapter',()=>{
 const f=fixture(['musical','abc','cutout']);
 try{
  const child={version:1,width:800,height:450,duration:1,sceneNotes:'PRIVATE_SCENE_NOTES',parts:[{id:'circle',type:'circle',geo:{r:20},fill:'#c84',keys:[{t:0,x:20,y:20},{t:1,x:80,y:40}]}]};
  const film={version:1,name:'Fixture production',width:800,height:450,duration:1,parts:[],scenes:[{source:'Animated scene',duration:1}],musical:{songs:[],audioClips:[{id:'voice',asset:'Voice',start:0,duration:1}],sfx:[]}};
  f.wiki.addTiddlers([{title:'Production',tags:['AniMusProjects'],type:'application/json',text:JSON.stringify(film)},{title:'Animated scene',type:'application/json',text:JSON.stringify(child)},{title:'Voice',type:'audio/wav',text:'UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='}]);
  const p=f.model.newProject('Animated story','en');p.passages[0].source={type:'animus',title:'Production'};
  const before=f.wiki.getTiddlerText('Animated scene'),html=f.publisher.prepareProject(p,f.wiki).passages[0].mediaHtml,data=jsonBlock(html,'publisher-data');
  assert.equal(data.presentation,'animus');assert.equal(data.startView,'performance');
  assert.ok(data.cutoutRows['Animated scene']);assert.match(data.cutoutRows.Voice.text,/^data:audio\/wav;base64,/);
  assert.match(html,/data-huwiki-animus-reader/);assert.doesNotMatch(html,/PRIVATE_SCENE_NOTES/);assert.equal(f.wiki.getTiddlerText('Animated scene'),before);
  f.wiki.addTiddler(new tw.Tiddler(f.wiki.getTiddler('Voice'),{publish:'no'}));
  assert.throws(()=>f.publisher.prepareProject(p,f.wiki),/dependency is private/);
 }finally{f.close();}
});
