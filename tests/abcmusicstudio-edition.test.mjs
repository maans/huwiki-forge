import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadChoices,composeWiki} from '../assembler/compose.mjs';
import {buildDriveWiki} from '../assembler/drive-bridge.mjs';
import {editionIndex} from '../scripts/build-forge-home.mjs';

const root=new URL('../',import.meta.url),base='https://forge.example/assembler/';
const fetchLocal=async url=>{
 const data=await readFile(new URL('.'+new URL(url).pathname,root),'utf8');
 return {ok:true,status:200,json:async()=>JSON.parse(data),text:async()=>data};
};

test('AbcMusicStudio is a standalone Forge Edition with Forge-selected startup language and no extra music packages',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio',language:'da-DK'},fetchLocal);
 const byTitle=new Map(tiddlers.map(t=>[t.title,t]));
 assert.equal(byTitle.get('$:/language').text,'$:/languages/da-DK');
 const french=await composeWiki({choices,editionId:'abcmusicstudio',language:'fr-FR'},fetchLocal);
 assert.equal(french.tiddlers.find(t=>t.title==='$:/language').text,'$:/languages/fr-FR');
 assert.equal(byTitle.get('$:/languages/fr-FR').version,'5.4.1');
 assert.equal(byTitle.get('$:/languages/da-DK').version,'5.4.1');
 assert.equal(byTitle.get('$:/DefaultTiddlers').text,'[[Tune book]]');
 assert.equal(tiddlers.filter(t=>t.type==='text/vnd.abc').length,2);
 assert.deepEqual(tiddlers.filter(t=>t['plugin-type']==='plugin').map(t=>t.title),['$:/plugins/maans/abc-music-studio']);
 const usual=await composeWiki({choices,language:'da-DK'},fetchLocal);
 assert.equal(usual.tiddlers.find(t=>t.title==='$:/language').text,'$:/languages/da-DK');
});

test('both Forge homepage links and the Drive bridge point to the same new Edition',async()=>{
 const card=(await editionIndex()).find(t=>t['edition-id']==='abcmusicstudio');
 for(const key of ['demo-url-da','demo-url-en','drive-url-da','drive-url-en'])
  assert.equal(new URL(card[key]).searchParams.get('edition'),'abcmusicstudio');
 const {name,html}=await buildDriveWiki({editionId:'abcmusicstudio',language:'en-GB'},{baseUrl:base,fetcher:fetchLocal});
 assert.equal(name,'Forge · AbcMusicStudio');
 assert.match(html,/"title":"\$:\/language","text":"\$:\/languages\/en-GB"/);
 assert.doesNotMatch(html,/1r6FPgXM1dEgSZr0imSWVgl6Bb1ec-NEB|Démo privée/);
});

test('the localized new-tune button uses one global procedure and an ordinary ABC title',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 for(const [lang,label] of [['fr','Nouvelle mélodie'],['en','New tune'],['da','Ny melodi']]){
  const welcome=content[root+'/Welcome/'+lang].text;
  assert.ok(welcome.includes('<<new-tune "'+label+'">>'));
  assert.doesNotMatch(welcome,/\\procedure|\$action-createtiddler/);
 }
 const procedure=content[root+'/macros'].text.split('\\procedure new-tune(label)')[1];
 assert.match(procedure,/\$basetitle=<<label>>[^\n]*type="text\/vnd\.abc"/);
 assert.doesNotMatch(procedure,/\$template=|\$overwrite=/);
});

test('plugin help is discoverable in all languages and includes a portable live score example',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const plugin=tiddlers.find(t=>t.title===root);
 assert.ok(plugin.list.split(' ').includes('readme'));
 const ts=JSON.parse(plugin.text).tiddlers;
 assert.equal(ts['AbcMusicStudio · Example tune'].type,'text/vnd.abc');
 assert.match(ts['AbcMusicStudio · Example note'].text,/<<abc-score "AbcMusicStudio · Example tune" "mandolin" button:"no">>/);
 for(const lang of ['fr','en','da']){
  const help=ts[root+'/Guide/'+lang].text;
  assert.ok(ts[root+'/Welcome/'+lang].text.includes('|AbcMusicStudio Help]]'));
  assert.ok(help.includes('<<abc-score "AbcMusicStudio · Example tune">>'));
  assert.ok(help.includes('<<abc-list>>'));
  assert.ok(help.includes('AbcMusicStudio · Example note'));
 }
});

test('all supported tune tags are accepted by the list and the tune view',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 for(const tag of ['Melodi','Tune','Mélodie']){
  assert.ok(content[root+'/macros'].text.includes('tag['+tag+']'));
  assert.ok(content[root+'/templates/Tune'].text.includes('tag['+tag+']'));
 }
 assert.ok(content[root+'/macros'].text.includes('tags=<<studio-tune-tag>>'));
});

test('inline display is an explicit choice documented in every language',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 assert.ok(content[root+'/macros'].text.includes('tune:"0",button:"yes"'));
 assert.ok(content[root+'/score.js'].text.includes('if(inline && $tw.browser && w)activate();'));
 for(const lang of ['fr','en','da']){
  const guide=content[root+'/Guide/'+lang].text;
  assert.ok(guide.includes('button:"no"'));
  assert.ok(guide.includes('AbcMusicStudio · Example note'));
 }
});

test('editor operation preserves surrounding text, quotes titles and inserts both score modes',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 const module={};
 (await import('node:vm')).runInNewContext(content[root+'/editor/insert-score.js'].text,{exports:module});
 const insert=(selection,button)=>{
  const op={selection,selStart:10,selEnd:10+selection.length};
  module['abcms-insert-score']({paramObject:{button,placeholder:'Tune title'}},op);
  return op;
 };
 const normal=insert(' Prøvepolka ','yes');
 assert.equal(normal.replacement,'<<abc-score "Prøvepolka">>');
 assert.equal(normal.cutStart,11);assert.equal(normal.cutEnd,21);
 assert.equal(insert('Polka "B"','no').replacement,`<<abc-score 'Polka "B"' button:"no">>`);
 const blank=insert('','no');assert.equal(blank.replacement,'<<abc-score "Tune title" button:"no">>');
 assert.equal(blank.replacement.slice(blank.newSelStart-blank.cutStart,blank.newSelEnd-blank.cutStart),'Tune title');
 const multi=insert('A\nB','no');assert.equal(multi.cutStart,13);assert.equal(multi.cutEnd,13);
 assert.ok(multi.replacement.startsWith('\n\n'));
 for(const lang of ['fr','en','da'])assert.ok(content[root+'/Guide/'+lang].text.includes('AbcMusicStudio · Editor practice'));
});

test('score resolves a unique displayed tune name, including French smart apostrophes',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 const module={};
 (await import('node:vm')).runInNewContext(content[root+'/resolve-tune.js'].text,{exports:module});
 const records=new Map(tiddlers.map(t=>[t.title,t]));
 const wiki={getTiddler:title=>records.has(title)?{fields:records.get(title)}:undefined,
  filterTiddlers:()=>[...records.values()].filter(t=>t.type==='text/vnd.abc').map(t=>t.title)};
 for(const name of ["Prøvepolka","Polka d'essai","Polka d’essai","Practice polka"])
  assert.equal(module.resolve(wiki,name).title,'Prøvepolka');
 assert.equal(module.resolve(wiki,'No match').reason,'missing');
 records.set('Another tune',{title:'Another tune',type:'text/vnd.abc','caption-fr':"Polka d’essai"});
 assert.equal(module.resolve(wiki,"Polka d'essai").reason,'ambiguous');
 assert.equal(module.resolve(wiki,'Prøvepolka').title,'Prøvepolka');
});

test('notation-only macro is local, with an optional heading and the licensed abc2svg renderer',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 assert.ok(content[root+'/macros'].text.includes('abc-notation(title,heading:"yes"'));
 const widget=content[root+'/notation.js'].text;
 assert.match(widget,/this\.getAttribute\("heading","yes"\)==="no"/);
 assert.match(widget,/setAttribute\("sandbox","allow-scripts"\)/);
 assert.match(widget,/default-src.*none.*script-src/);
 assert.doesNotMatch(widget,/abcmusicstudio\.org|allow-same-origin/);
 const hash=(await import('node:crypto')).createHash;
 assert.equal(hash('sha256').update(Buffer.from(content[root+'/vendor/notation-data'].text,'base64')).digest('hex'),
  'f2be35c13279fef44cf199fa79e16b5f3a6160a8b48b14163cb8d2af74bef5c6');
 assert.equal(hash('sha256').update(await readFile(new URL('../editions/abcmusicstudio/vendor/abc2svg-1.22.1-source.tar.gz',import.meta.url))).digest('hex'),
  'e16fd326576e1ab913239bbc6b464f6f9c5ed4f0d2c5de8dd58f094ee94121cb');
 const module={};
 (await import('node:vm')).runInNewContext(content[root+'/editor/insert-score.js'].text,{exports:module});
 const op={selection:'Prøvepolka',selStart:0,selEnd:10};
 module['abcms-insert-score']({paramObject:{mode:'notation',button:'no'}},op);
 assert.equal(op.replacement,'<<abc-notation "Prøvepolka">>');
 for(const lang of ['fr','en','da'])assert.ok(content[root+'/Guide/'+lang].text.includes('heading:"no"'));
});

test('the Studio player hands the displayed tune to the beta Backing Machine',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 assert.match(content[root+'/score.js'].text,/input=\{abc:shownAbc,backing:true\}/);
 assert.doesNotMatch(content[root+'/score.js'].text,/link\.href=.*backing-machine/);
 for(const lang of ['en','da','fr'])assert.doesNotMatch(content[root+'/Welcome/'+lang].text,/Paste ABC|Coller une partition ABC/);
});
