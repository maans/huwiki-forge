import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const root=new URL('../',import.meta.url),modules={};
const plain=value=>JSON.parse(JSON.stringify(value));
for(const name of ['model','interop','reader','publisher']){
 const exports={};
 vm.runInNewContext(await readFile(new URL(`plugins/story-studio/src/${name}.js`,root),'utf8'),{
  exports,require:title=>{const key=title.split('/').at(-1).replace(/\.js$/,'');assert.ok(modules[key],title);return modules[key];},console
 },{filename:name+'.js'});
 modules[name]=exports;
}
const {model,interop,reader,publisher}=modules;
let sugarcube;
vm.runInNewContext(await readFile(new URL('plugins/story-formats/vendor/sugarcube-2.37.3/format.js',root),'utf8'),{
 window:{storyFormat:value=>{sugarcube=value;}}
},{timeout:2000});
assert.equal(sugarcube.name,'SugarCube');
assert.equal(sugarcube.version,'2.37.3');

function wiki(extra=[]){
 const rows=[{title:'$:/plugins/huwiki/story-studio/reader.css',text:'body { color: #234; }'},
  {title:'$:/plugins/huwiki/story-studio/LICENSE',text:'MIT test license'},
  {title:'$:/plugins/huwiki/story-formats/SugarCube-2.37.3',text:JSON.stringify(sugarcube)},...extra];
 const map=new Map(rows.map(fields=>[fields.title,{fields}]));
 return {getTiddler:title=>map.get(title),getTiddlerText:(title,fallback='')=>map.get(title)?.fields.text??fallback,each:fn=>map.forEach((value,key)=>fn(value,key))};
}
function story(){
 const p=model.newProject('Harbour & home','en'),start=p.passages[0],gate=model.newPassage('The gate'),end=model.newPassage('Home');
 start.name='The harbour';start.text='# Two paths\nYou can **find** a key.\n\n*Choose* carefully.';
 p.variables={key:false,points:0};p.passages.push(gate,end);gate.text='Can you open the gate?';end.text='You made it.';end.ending=true;
 start.choices=[{id:'take',label:'Take the key',target:gate.id,condition:null,effects:[{variable:'key',operator:'set',value:true},{variable:'points',operator:'add',value:1}]},
  {id:'leave',label:'Leave the key',target:gate.id,condition:null,effects:[]}];
 gate.choices=[{id:'unlock',label:'Unlock the gate',target:end.id,condition:{variable:'key',operator:'eq',value:true},effects:[{variable:'points',operator:'add',value:2}]}];
 return p;
}
function privateStory(){
 const p=story();p.notes='PRIVATE_NOTES';p.privateProperty='PRIVATE_TOP';p.metadata.hidden={text:'PRIVATE_PROJECT_META'};p.metadata.storyData={extra:'PRIVATE_STORYDATA'};
 const scene=p.passages[1];scene.privateProperty='PRIVATE_SCENE';scene.metadata={comment:'PRIVATE_SCENE_META'};
 scene.source={type:'slideshow',title:'PRIVATE_SOURCE'};scene.mediaHtml='<html><body>Published media</body></html>';
 const choice=scene.choices[0];choice.metadata={notes:'PRIVATE_CHOICE'};choice.condition.metadata={notes:'PRIVATE_CONDITION'};choice.effects[0].metadata={notes:'PRIVATE_EFFECT'};
 return p;
}
function nativePayload(output){
 const match=/<script type="application\/json" id="forge-story-data">([\s\S]*?)<\/script>/.exec(output);
 assert.ok(match,'a native reader includes editable story data');return JSON.parse(match[1]);
}

test('story languages survive native storage and export independently of the editor UI',()=>{
 for(const language of ['fr','en-GB','da-DK','zh-Hant']){
  const project=model.newProject('Original story',language);
  assert.equal(model.normalize(project).language,language);
  const rows=model.toTiddlers(project),stored=model.fromWiki(wiki(rows),model.storyTitle(project.id));
  assert.equal(stored.language,language);
  const output=publisher.publish(stored,wiki());
  assert.ok(output.includes('<html lang="'+language+'">'));
  assert.equal(nativePayload(output).language,language);
  assert.equal(interop.parseTwee(interop.exportTwee(project)).project.language,language);
  const imported=interop.parseTwee(':: StoryTitle\nAn imported story\n\n:: Start\nA beginning.').project;
  imported.language=language;
  assert.equal(interop.parseTwee(interop.exportTwee(imported)).project.language,language);
 }
 const invalid=model.newProject('Invalid');invalid.language='fr" onclick="alert(1)';
 assert.throws(()=>model.normalize(invalid),/Invalid story language tag/);
});

test('native choices apply conditions and effects; back and restart restore the complete state',()=>{
 const p=story(),s=reader.createSession(p),initial=plain(s.state());
 assert.equal(s.choices().length,2);
 s.choose('leave');assert.equal(s.choices().length,0);assert.equal(s.state().variables.points,0);
 s.back();assert.deepEqual(plain(s.state()),initial);
 s.choose('take');assert.equal(s.choices()[0].id,'unlock');
 assert.deepEqual(plain(s.state().variables),{key:true,points:1});
 s.choose('unlock');assert.equal(s.scene().name,'Home');assert.equal(s.state().variables.points,3);assert.equal(s.choices().length,0);
 s.back();assert.equal(s.scene().name,'The gate');assert.deepEqual(plain(s.state().variables),{key:true,points:1});
 s.back();assert.deepEqual(plain(s.state()),initial);
 s.choose('take');s.restart();assert.deepEqual(plain(s.state()),initial);assert.equal(s.canBack(),false);
 assert.deepEqual(plain(p.variables),{key:false,points:0},'playing never changes author defaults');
});

test('a failed choice never partially applies effects or advances history',()=>{
 const p=story(),start=p.passages[0];
 start.choices[0].effects.push({variable:'missing',operator:'set',value:true});
 const s=reader.createSession(p),before=plain(s.snapshot());
 assert.throws(()=>s.choose('take'),/Unknown variable/);
 assert.deepEqual(plain(s.snapshot()),before);
 assert.throws(()=>s.choose('unknown'),/not available/);
 assert.deepEqual(plain(s.snapshot()),before);
 start.choices[1].target='missing-scene';assert.throws(()=>s.choose('leave'),/destination/);
 assert.deepEqual(plain(s.snapshot()),before);
});

test('reader checkpoints restore independently of Twine and reject corrupt values atomically',()=>{
 const p=story(),s=reader.createSession(p);s.choose('take');
 const serialized=JSON.stringify(s.snapshot()),fresh=reader.createSession(p);
 fresh.restore(JSON.parse(serialized));assert.equal(fresh.scene().name,'The gate');assert.equal(fresh.canBack(),true);
 assert.deepEqual(plain(fresh.state().variables),{key:true,points:1});
 const before=plain(fresh.snapshot()),corrupt=JSON.parse(serialized);corrupt.at(-1).variables.points='not a number';
 assert.throws(()=>fresh.restore(corrupt),/Invalid saved variable/);
 assert.deepEqual(plain(fresh.snapshot()),before);
 fresh.back();assert.equal(fresh.state().variables.key,false);
});

test('native and SugarCube exports agree on explicit endings and line-wise prose',()=>{
 const p=story(),s=p.passages[0];s.ending=true;
 assert.equal(reader.createSession(p).choices().length,0);
 const output=interop.representation(p),body=output.passages.find(p=>p.name==='Scene: The harbour').text;
 assert.match(body,/^<html><h1>The harbour<\/h1>/);
 assert.doesNotMatch(body,/<<link/);
 const text='# Heading\nAdjacent body\n\n## Second\n**Bold** and *italic*.\nLiteral [[brackets]] & <script>.';
 const native=reader.renderProse(text),twine=interop.proseHtml(text).replace(/&#91;/g,'[').replace(/&#93;/g,']');
 assert.equal(native,twine);
 assert.match(native,/<h2>Heading<\/h2>\n<p>Adjacent body<\/p>/);
 assert.match(native,/<h3>Second<\/h3>/);
 assert.doesNotMatch(native,/<script>/);
});

test('native public payload recursively excludes private author data and source references',()=>{
 const p=privateStory(),published=publisher.publish(p,wiki()),payload=nativePayload(published);
 assert.doesNotMatch(published,/PRIVATE_/);
 assert.equal(payload.notes,'');assert.equal(payload.passages[1].source,undefined);
 assert.equal(payload.passages[1].mediaHtml,p.passages[1].mediaHtml);
 assert.deepEqual(payload.variables,{key:false,points:0});
 assert.equal(payload.metadata.ifid,p.metadata.ifid);
 assert.equal(p.notes,'PRIVATE_NOTES','publication does not modify the author project');
 p.metadata.ifid={notes:'PRIVATE_IFID_OBJECT'};
 assert.doesNotMatch(JSON.stringify(publisher.publicProject(p)),/PRIVATE_/);
 assert.equal(typeof publisher.publicProject(p).metadata.ifid,'string');
});

test('native Twee and Twine snapshots recursively exclude private metadata too',()=>{
 const p=privateStory(),twee=interop.exportTwee(p),data=interop.exportTwineData(p);
 assert.doesNotMatch(twee,/PRIVATE_/);assert.doesNotMatch(data,/PRIVATE_/);
 const restored=interop.parseTwee(twee).project;
 assert.equal(restored.mode,'forge');assert.equal(restored.notes,'');
 assert.equal(restored.passages[1].mediaHtml,p.passages[1].mediaHtml);
 assert.equal(restored.passages[1].source,undefined);
});

test('native reader publication escapes injected titles and closing script text',()=>{
 const p=story();p.title='Trip </title><script>window.BAD=1</script> & "friends"';
 p.passages[0].text='Literal </script><script>window.BAD=2</script>';
 const output=publisher.publish(p,wiki()),payload=nativePayload(output);
 assert.match(output,/<title>Trip &lt;\/title&gt;&lt;script&gt;window.BAD=1&lt;\/script&gt; &amp; &quot;friends&quot;<\/title>/);
 assert.equal(payload.title,p.title);assert.equal(payload.passages[0].text,p.passages[0].text);
 assert.equal((output.match(/<script>/g)||[]).length,1,'only the intended player script is executable');
});

test('imported runtime publication preserves script bytes, including literal title markup',()=>{
 const p=interop.parseTwee(':: StoryData\n{"format":"MyCustomFormat","format-version":"9.0.0","start":"Start"}\n:: StoryTitle\nNew title\n:: Start\nText').project;
 const script='<script>const text="<title>Runtime string</title>"; window.RUNTIME_FLAG=true;</script>';
 p.metadata.htmlTemplate='<html><head>'+script+'<title>Old title</title></head><body>'+interop.TEMPLATE_MARKER+'</body></html>';
 const output=publisher.publishTwine(p,wiki());
 assert.ok(output.includes(script),'the original runtime script must remain byte-for-byte unchanged');
 assert.match(output,/<tw-storydata\b/);assert.doesNotMatch(output,/__FORGE_TWINE_STORY_DATA__/);
});

test('compiling a native story uses the bundled real SugarCube runtime and exact version matching',()=>{
 const p=story();p.title='Harbour & "home"';
 const output=publisher.publishTwine(p,wiki());
 assert.ok(output.length>100000,'the actual offline SugarCube engine is included');
 assert.match(output,/<tw-storydata[^>]*format="SugarCube"[^>]*format-version="2\.37\.3"/);
 assert.doesNotMatch(output,/\{\{STORY_DATA\}\}|\{\{STORY_NAME\}\}/);
 const imported=interop.parseTwee(':: StoryData\n{"format":"SugarCube","format-version":"2.0.0"}\n:: Start\nHello').project;
 assert.throws(()=>publisher.publishTwine(imported,wiki()),/unavailable/);
});

// Optional real DOM integration. The repository has no production DOM dependency.
// Run with FORGE_STORY_DOM_MODULE=/absolute/path/to/jsdom/lib/api.js.
let JSDOM,VirtualConsole;
if(process.env.FORGE_STORY_DOM_MODULE){({JSDOM,VirtualConsole}=createRequire(import.meta.url)(process.env.FORGE_STORY_DOM_MODULE));}
const domOptions=JSDOM?{}:{skip:'Set FORGE_STORY_DOM_MODULE to run the real DOM integration checks'};
function makeDom(output,execute=false){
 const errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(output,{url:'https://forge-story.test/',runScripts:execute?'dangerously':undefined,pretendToBeVisual:true,virtualConsole,beforeParse(window){window.scrollTo=()=>{};window.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});Object.defineProperty(window.HTMLElement.prototype,'clientWidth',{get(){return 1024;}});Object.defineProperty(window.HTMLElement.prototype,'clientHeight',{get(){return 768;}});}});
 dom.scriptErrors=errors;return dom;
}
async function until(predicate,description){
 for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10));}
 throw new Error('Timed out waiting for '+description);
}

test('native player really renders, saves and resumes a reading position, and reimports',domOptions,async()=>{
 const p=story(),output=publisher.publish(p,wiki()),dom=makeDom(output,true);
 try{
  const {document}=dom.window;assert.equal(document.querySelector('#story h1').textContent,'The harbour');
  document.querySelector('.choice').click();assert.equal(document.querySelector('#story h1').textContent,'The gate');
  document.getElementById('bookmark').click();
  const checkpoint=JSON.parse(dom.window.localStorage.getItem('forge-story-position:'+p.id));
  assert.equal(checkpoint.states.at(-1).variables.key,true);
  document.getElementById('restart').click();assert.equal(document.querySelector('#story h1').textContent,'The harbour');
  document.getElementById('resume').click();assert.equal(document.querySelector('#story h1').textContent,'The gate');
  document.querySelector('.choice').click();assert.equal(document.querySelector('#story h1').textContent,'Home');
  const imported=interop.parseTwineHtml(output,dom.window.DOMParser).project;
  assert.equal(imported.mode,'forge');assert.equal(imported.title,p.title);assert.deepEqual(plain(imported.passages),plain(p.passages));
  await new Promise(r=>setTimeout(r,20));assert.equal(dom.scriptErrors.length,0);
 }finally{dom.window.close();}
});

test('unknown Twine HTML imports inertly, keeps its exact runtime and preserves raw JavaScript',domOptions,()=>{
 const host=makeDom('<!doctype html><html></html>');
 try{
  const source='<!doctype html><html><head><title>Old</title><script>window.IMPORT_CANARY=true;</script></head><body><tw-storydata name="Imported" format="Custom" format-version="5" ifid="X" startnode="1"><style type="text/twine-css">.x{color:red}</style><script type="text/twine-javascript">window.AUTHOR_SCRIPT=true;</script><tw-passagedata pid="1" name="Start" tags="" position="2,3">Hello</tw-passagedata></tw-storydata></body></html>';
  const result=interop.parseTwineHtml(source,host.window.DOMParser);
  assert.equal(host.window.IMPORT_CANARY,undefined);assert.equal(host.window.AUTHOR_SCRIPT,undefined);
  assert.equal(result.project.script,'window.AUTHOR_SCRIPT=true;');
  assert.equal(result.project.metadata.htmlTemplate.replace(interop.TEMPLATE_MARKER,interop.locateStoryData(source).html),source);
  result.project.passages[0].text='Changed';const output=publisher.publishTwine(result.project,wiki());
  assert.ok(output.includes('<script>window.IMPORT_CANARY=true;</script>'));assert.ok(output.includes('Changed'));
  assert.equal(host.window.IMPORT_CANARY,undefined);
 }finally{host.window.close();}
});

test('the real SugarCube engine plays exported conditions, effects, media and an ending',domOptions,async()=>{
 const p=story();p.title='Trip </title><script>window.BAD=true</script> & "home"';
 p.passages[0].image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
 p.passages[0].mediaHtml='<html>\n<body>Media<script>window.MEDIA_CANARY=true;</script></body></html>';
 p.passages[2].choices=[{id:'ignored-ending-choice',label:'This ending must stay final',target:p.start,condition:null,effects:[]}];
 const output=publisher.publishTwine(p,wiki()),dom=makeDom(output,true);
 try{
  await until(()=>dom.window.document.querySelector('#passages .passage'),'SugarCube startup');
  const document=dom.window.document,passage=()=>document.querySelector('#passages .passage:last-child');
  assert.equal(dom.window.BAD,undefined);assert.equal(dom.window.MEDIA_CANARY,undefined);
  assert.equal(passage().querySelector('h1').textContent,'The harbour');
  assert.equal(passage().querySelector('h2').textContent,'Two paths');
  assert.equal(passage().querySelector('img').getAttribute('src'),p.passages[0].image);
  assert.equal(passage().querySelector('iframe').getAttribute('srcdoc'),p.passages[0].mediaHtml);
  const findChoice=label=>Array.from(passage().querySelectorAll('a')).find(a=>a.textContent===label);
  findChoice('Leave the key').click();await until(()=>passage().querySelector('h1')?.textContent==='The gate','gate without key');
  assert.equal(findChoice('Unlock the gate'),undefined);
  dom.window.SugarCube.Engine.backward();await until(()=>passage().querySelector('h1')?.textContent==='The harbour','back to harbour');
  findChoice('Take the key').click();await until(()=>passage().querySelector('h1')?.textContent==='The gate','gate with key');
  assert.equal(dom.window.SugarCube.State.variables.forgeState.points,1);
  findChoice('Unlock the gate').click();await until(()=>passage().querySelector('h1')?.textContent==='Home','ending');
  assert.equal(dom.window.SugarCube.State.variables.forgeState.points,3);
  assert.equal(findChoice('This ending must stay final'),undefined);
  assert.equal(document.querySelector('.error'),null);
 }finally{dom.window.close();}
});

test('Twine HTML roundtrip restores native controls, and source edits invalidate the snapshot',domOptions,()=>{
 const p=story(),output=publisher.publishTwine(p,wiki()),dom=makeDom('');
 try{
  const same=interop.parseTwineHtml(output,dom.window.DOMParser);
  assert.equal(same.project.mode,'forge');assert.deepEqual(plain(same.project.passages),plain(p.passages));
  const changed=output.replace('&lt;h1&gt;The harbour&lt;/h1&gt;','&lt;h1&gt;New harbour&lt;/h1&gt;');
  const result=interop.parseTwineHtml(changed,dom.window.DOMParser);
  assert.equal(result.project.mode,'twine');assert.ok(result.project.metadata.htmlTemplate);
  assert.ok(result.project.passages.some(p=>p.text.includes('<h1>New harbour</h1>')));
 }finally{dom.window.close();}
});


test('native and Twine readers preserve direct HTTPS image links; unsafe schemes are rejected',()=>{
 const p=story(),url='https://images.example.org/story/first-scene.webp?size=large&v=2';
 p.passages[0].image=url;
 assert.ok(model.isRemoteImageUrl(url));
 assert.equal(model.validate(p).some(issue=>issue.code==='image'),false);
 const native=publisher.publish(p,wiki()),payload=nativePayload(native);
 assert.equal(payload.passages[0].image,url);
 assert.ok(native.includes(url));
 const html=publisher.publishTwine(p,wiki());
 assert.ok(html.includes(url.replace(/&/g,'&amp;')),'SugarCube safely escapes URL query separators in the HTML passage');
 const stored=model.toTiddlers(p),restored=model.fromWiki(wiki(stored),model.storyTitle(p.id));
 assert.equal(restored.passages[0].image,url);
 for(const invalid of ['javascript:alert(1)','http://images.example.org/a.jpg','data:text/html;base64,PHNjcmlwdD4=','https://user:pass@images.example.org/a.jpg','https://images.example.org/a.jpg" onerror="alert(1)']) {
  p.passages[0].image=invalid;
  assert.equal(model.isRemoteImageUrl(invalid),false);
  assert.ok(model.validate(p).some(issue=>issue.level==='error'&&issue.code==='image'),invalid);
 }
 p.passages[0].image='data:image/png;base64,aGVsbG8=';
 assert.equal(model.validate(p).some(issue=>issue.code==='image'),false,'embedded image support remains');
});
