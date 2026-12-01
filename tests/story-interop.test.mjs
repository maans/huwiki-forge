import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
function plain(value){return JSON.parse(JSON.stringify(value));}
const modules={};
for(const name of ['model','interop']){
 const exports={};
 const source=await readFile(new URL(`plugins/story-studio/src/${name}.js`,root),'utf8');
 vm.runInNewContext(source,{exports,require:title=>{const key=title.split('/').at(-1).replace(/\.js$/,'');assert.ok(modules[key],title);return modules[key];},console},{filename:name+'.js'});
 modules[name]=exports;
}
const {model,interop}=modules;
function store(seed=[]){
 const data=new Map(seed.map(t=>[t.title,{fields:{...t}}]));
 return {data,getTiddler:title=>data.get(title),each:callback=>data.forEach((t,title)=>callback(t,title)),addTiddler:t=>data.set(t.title,{fields:{...t}}),deleteTiddler:title=>data.delete(title)};
}
function story(){
 const p=model.newProject('Nøglen til havnen','da');
 p.author='Måns';p.notes='Private author research';p.description='Et lille valg.';
 p.variables={nøgle:false,point:0};
 const start=p.passages[0],end=model.newPassage('Hjem gennem porten');
 start.text='# Havnen\n\nTwo ways. **Find nøglen** or *wait*.\nLiteral <<print 42>> and [[brackets]].';
 start.choices=[{id:model.uid(),label:'Tag nøglen → gå hjem',target:end.id,condition:{variable:'nøgle',operator:'eq',value:false},effects:[{variable:'nøgle',operator:'set',value:true},{variable:'point',operator:'add',value:1}]}];
 end.text='Du er hjemme.';end.ending=true;end.x=320;end.y=80;p.passages.push(end);return p;
}

test('native scenes remain separate editable tiddlers with stable ownership and IDs',()=>{
 const p=story(),wiki=store([{title:'Private research',text:'Keep me'}]);
 const title=model.saveProject(wiki,p),sceneTitle=model.sceneTitle(p.id,p.passages[0].id);
 assert.equal(title,model.storyTitle(p.id));
 assert.equal(wiki.getTiddler(sceneTitle).fields.text,p.passages[0].text);
 assert.deepEqual(plain(model.fromWiki(wiki,title)),plain(p));
 p.passages[0].name='Nyt navn';model.saveProject(wiki,p);
 assert.equal(wiki.getTiddler(sceneTitle).fields.caption,'Nyt navn');
 assert.equal(wiki.getTiddler('Private research').fields.text,'Keep me');
 assert.equal(model.listStories(wiki)[0].name,p.title);
});

test('saving and removing scenes affects only the selected owned story',()=>{
 const a=story(),b=story(),wiki=store();model.saveProject(wiki,a);model.saveProject(wiki,b);
 const bBefore=plain(model.fromWiki(wiki,model.storyTitle(b.id)));
 const removed=a.passages.pop();a.passages[0].choices[0].target='';model.saveProject(wiki,a);
 assert.equal(wiki.getTiddler(model.sceneTitle(a.id,removed.id)),undefined);
 assert.deepEqual(plain(model.fromWiki(wiki,model.storyTitle(b.id))),bBefore);
 assert.equal(model.fromWiki(wiki,model.storyTitle(a.id)).passages[0].choices[0].target,'');
 assert.ok(model.validate(a).some(i=>i.level==='error'&&i.code==='target'));
 assert.throws(()=>interop.exportTwee(a),/destination/);
});

test('a colliding unrelated tiddler prevents all writes, and duplicate IDs cannot overwrite scenes',()=>{
 const p=story(),reserved=model.sceneTitle(p.id,p.passages[1].id),wiki=store([{title:reserved,text:'Unrelated'}]);
 assert.throws(()=>model.saveProject(wiki,p),/unrelated tiddler/);
 assert.equal(wiki.data.size,1);
 p.passages[1].id=p.passages[0].id;
 assert.throws(()=>model.saveProject(store(),p),/unique/);
});

test('JSON metadata/source snapshots survive normalization and wiki saves',()=>{
 const p=story();p.metadata.research={labels:['draft'],date:'2026-12-01'};
 p.passages[0].source={type:'slideshow',title:'Min præsentation'};
 p.passages[0].mediaHtml='<html><body>Scene</body></html>';
 const wiki=store();model.saveProject(wiki,p);
 assert.deepEqual(plain(model.fromWiki(wiki,model.storyTitle(p.id))),plain(p));
});

test('prototype keys, circular and nonfinite values are rejected recursively',()=>{
 const p=story();p.metadata=JSON.parse('{"__proto__":{"polluted":true}}');
 assert.throws(()=>model.normalize(p),/Reserved key/);
 const q=story();q.metadata.loop=q;assert.throws(()=>model.normalize(q),/Circular/);
 const r=story();r.variables.points=Infinity;assert.throws(()=>model.normalize(r),/Invalid JSON/);
 assert.equal({}.polluted,undefined);
});

test('all supported static link forms are detected and computed links are left to Twine',()=>{
 const text='[[Port]] [[Walk->Port]] [[Port<-Return]] [[Go|Port]] [[$destination]] [[Get->Port][$key = true]]';
 assert.deepEqual(plain(model.extractLinks(text)),[{label:'Port',target:'Port'},{label:'Walk',target:'Port'},{label:'Return',target:'Port'},{label:'Go',target:'Port'},{label:'Get',target:'Port'}]);
});

test('Twee 3 import/export preserves raw macros, code, escaped names, tags and metadata',()=>{
 const source=`:: StoryTitle\nFærgen & the key\n\n:: StoryData\n{"ifid":"TEST-IFID","format":"SugarCube","format-version":"2.37.3","start":"Start","zoom":0.7,"tag-colors":{"nøgle":"#f90"},"custom":{"language":"da"}}\n\n:: Start [intro] {"position":"20,40","size":"160,90","custom":"unchanged"}\n<<set $key = true>>\n[[Åbn->Port \\ [x]]]\n\n:: Port \\\\ \\[x\\] [harbor] {"position":"320,40"}\n<<if $key>>Hjem!<</if>>\n\n:: Logic [script]\nwindow.answer = "</script> & æ";\n\n:: Design [stylesheet]\nbody::before { content: "</style>"; }\n`;
 const first=interop.parseTwee(source).project;
 assert.equal(first.format,'SugarCube');assert.equal(first.script,'window.answer = "</script> & æ";');
 assert.equal(first.passages[1].name,'Port \\ [x]');
 assert.equal(first.passages[0].metadata.custom,'unchanged');
 const second=interop.parseTwee(interop.exportTwee(first)).project;
 for(const field of ['title','format','formatVersion','script','stylesheet']) assert.equal(second[field],first[field]);
 assert.deepEqual(second.passages.map(p=>[p.name,p.text,p.tags,p.metadata]),first.passages.map(p=>[p.name,p.text,p.tags,p.metadata]));
 assert.equal(second.metadata.storyData.custom.language,'da');
});

test('malformed Twee fails visibly rather than silently dropping passages or metadata',()=>{
 assert.throws(()=>interop.parseTwee('some prose\n:: Start\nText'),/start with/);
 assert.throws(()=>interop.parseTwee(':: Start\nText\n:: Start\nOther'),/Duplicate/);
 assert.throws(()=>interop.parseTwee(':: Start {bad}\nText'),/Invalid passage metadata/);
 assert.throws(()=>interop.parseTwee(':: StoryData\n{"start":"missing"}\n:: Start\nText'),/beginning/);
 assert.throws(()=>interop.parseTwee(':: StoryData\n{"constructor":{}}\n:: Start\nText'),/Reserved key/);
});

test('native Twee is playable SugarCube source and reimports structured choices when unchanged',()=>{
 const p=story();p.passages[0].tags=['script','stylesheet','scene with spaces'];
 const twee=interop.exportTwee(p),result=interop.parseTwee(twee);
 assert.match(twee,/"format": "SugarCube"/);
 assert.match(twee,/<<set \$forgeState = /);
 assert.match(twee,/<<if \$forgeState\["nøgle"\] === false>>/);
 assert.match(twee,/<<set \$forgeState\["point"\] = \$forgeState\["point"\] \+ 1>>/);
 assert.match(twee,/&lt;&lt;print 42&gt;&gt;/);
 assert.match(twee,/&#91;&#91;brackets&#93;&#93;/);
 assert.equal(result.project.mode,'forge');
 assert.deepEqual(plain(result.project.passages),plain(p.passages));
 assert.deepEqual(plain(result.project.variables),plain(p.variables));
 assert.equal(result.project.notes,'');
 assert.equal(twee.includes('Private author research'),false);
 assert.deepEqual(plain(result.warnings),[]);
});

test('external source edits invalidate the native snapshot and preserve the changed Twine code',()=>{
 const twee=interop.exportTwee(story()).replace('<p>Two ways.','<p>New route.');
 const result=interop.parseTwee(twee);
 assert.equal(result.project.mode,'twine');
 assert.ok(result.project.passages.some(p=>p.text.includes('<p>New route.')));
 assert.equal(result.warnings.length,1);
});

test('native media must be prepared and is exported as an isolated self-contained frame',()=>{
 const p=story();p.passages[0].source={type:'animus',title:'Private source name'};
 assert.throws(()=>interop.exportTwee(p),/Prepare the linked scene/);
 p.passages[0].mediaHtml='<html><script>window.x=1;</script><body>Show</body></html>';
 const twee=interop.exportTwee(p);
 assert.match(twee,/sandbox="allow-scripts allow-presentation"/);
 assert.match(twee,/srcdoc="&lt;html&gt;/);
 assert.equal(twee.includes('Private source name'),false);
 const restored=interop.parseTwee(twee).project;
 assert.equal(restored.passages[0].mediaHtml,p.passages[0].mediaHtml);
 assert.equal(restored.passages[0].source,undefined);
});

test('Twine HTML data escapes story/passage data while preserving script and style semantics',()=>{
 const p=interop.parseTwee(':: StoryData\n{"format":"SugarCube","start":"Start"}\n:: StoryTitle\n"A & B" <script>\n:: Start\nHello </tw-passagedata><script>evil()</script>\n:: Logic [script]\nvar x="</script>";\n:: CSS [stylesheet]\nbody::after{content:"</style>";}').project;
 const data=interop.exportTwineData(p);
 assert.match(data,/name="&quot;A &amp; B&quot; &lt;script&gt;"/);
 assert.match(data,/Hello &lt;\/tw-passagedata&gt;&lt;script&gt;evil\(\)&lt;\/script&gt;/);
 assert.match(data,/var x="<\\\/script>";/);
 assert.match(data,/data-forge-original=/);
 assert.equal((data.match(/<tw-passagedata\b/g)||[]).length,1);
});

test('the original runtime locator ignores storydata strings in scripts, comments and quoted attributes',()=>{
 const source='<html><head><script>const text="<tw-storydata>fake</tw-storydata>";</script></head><body><!--<tw-storydata>fake</tw-storydata>--><div title="a > b"></div><tw-storydata name="X > Y"><style type="text/twine-css">x{content:"<tw-storydata>"}</style><tw-passagedata pid="1" name="Start">Hello</tw-passagedata></tw-storydata><script>tail()</script></body></html>';
 const span=interop.locateStoryData(source);
 assert.equal(span.html.startsWith('<tw-storydata name="X > Y">'),true);
 assert.equal(source.slice(span.start,span.end),span.html);
 const template=source.slice(0,span.start)+interop.TEMPLATE_MARKER+source.slice(span.end);
 assert.equal(template.replace(interop.TEMPLATE_MARKER,span.html),source);
 assert.throws(()=>interop.locateStoryData('<tw-storydata></tw-storydata><tw-storydata></tw-storydata>'),/multiple stories/);
});

test('exporting imported HTML metadata to Twee never copies the original HTML runtime',()=>{
 const p=interop.parseTwee(':: Start\nHello').project;p.metadata.htmlTemplate='<html>RUNTIME_PRIVATE_SENTINEL</html>';
 assert.equal(interop.exportTwee(p).includes('RUNTIME_PRIVATE_SENTINEL'),false);
});
