import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const base=new URL('../plugins/abc/',import.meta.url);
const dist=JSON.parse(await readFile(new URL('dist/plugin.json',base),'utf8'));
const packageTiddlers=JSON.parse(dist.text).tiddlers;
const modules=["audio-controller.js","chord-overview.js","floating-mixer.js","metronome.js","mini-youtube.js","minimal-player.js","performance-timeline.js","projector-sources.js","projector-view.js","projector.js","song-views.js","transport-controls.js","transport-follow.js"];
test('Projector, transport and mixer updates are shipped by the shared ABC plugin',async()=>{
 for(const file of modules){
  const title='$:/plugins/huwiki/abc/'+file;
  assert.ok(packageTiddlers[title],title+' missing from plugin');
  assert.equal(packageTiddlers[title].text,await readFile(new URL('src/'+file,base),'utf8'),file+' source and distribution differ');
 }
 assert.equal(packageTiddlers['$:/plugins/huwiki/abc/projector-view.js']['module-type'],'widget');
 assert.equal(packageTiddlers['$:/plugins/huwiki/abc/projector.css'].type,'text/css');
 assert.ok(String(packageTiddlers['$:/plugins/huwiki/abc/projector.css'].tags).includes('$:/tags/Stylesheet'));
 assert.match(packageTiddlers['$:/plugins/huwiki/abc/projector-window'].text,/huwabc-projector-view/);
 const info=JSON.parse(await readFile(new URL('plugin-info.json',base),'utf8'));
 assert.equal(dist.version,info.version);
});
test('Music and Repertoire editions both install the same shared ABC release',async()=>{
 for(const edition of ['music','repertoire']){
  const data=JSON.parse(await readFile(new URL('../editions/'+edition+'/manifest.json',import.meta.url),'utf8'));
  assert.ok(data.plugins.includes('../../plugins/abc/dist/plugin.json'),edition+' is missing ABC');
 }
});
test('Projector source discovery includes plain song text and a deliberate pause screen',async()=>{
 const code=await readFile(new URL('src/projector-sources.js',base),'utf8'),library={};
 runInNewContext(code,{exports:library,URL});
 const wiki={getTiddler(){return null;},allTitles(){return [];}};
 const choices=library.listSources(wiki,{title:'Example'},'Example','da');
 assert.equal(choices[0].id,'text');assert.equal(choices.at(-1).id,'pause');
 assert.ok(!choices.some(v=>v.kind==='pdf'));
});

test('The original acoustic 2015 jingle is offered as YouTube in the shared Forge mixer',async()=>{
 const jingle=JSON.parse(await readFile(new URL('../editions/shared/jingle.json',import.meta.url),'utf8')).find(t=>t.title==='TiddlyWiki Jingle');
 assert.ok(jingle,'The public Forge and Music Edition must have a common jingle');
 assert.equal(jingle['repertoire-youtube'],'https://www.youtube.com/watch?v=1eMim5JGqpo');
 const player={};
 runInNewContext(await readFile(new URL('src/mini-youtube.js',base),'utf8'),{exports:player});
 const wiki={getTiddler:title=>title===jingle.title?{fields:jingle}:null};
 const video=player.video(wiki,jingle.title);
 assert.equal(video.id,'1eMim5JGqpo');
 assert.match(video.title,/akustisk guitar/);
 for(const edition of ['forge','music']){
  const manifest=JSON.parse(await readFile(new URL('../editions/'+edition+'/manifest.json',import.meta.url),'utf8'));
  assert.ok(manifest.tiddlers.includes('../shared/jingle.json'),edition+' does not share the jingle');
 }
});

test('chord-sheet lyrics follow exact authored note anchors across two repeat visits',async()=>{
 const code=await readFile(new URL('src/projector.js',base),'utf8'),P={};
 runInNewContext(code,{exports:P,require:id=>id.endsWith('projector-sources.js')?
  {listSources:()=>[]}:{describe:()=>({rows:[]})}});
 const source='X:1\nK:C\n|: C D :|';
 const fields={'repertoire-projector-slides':JSON.stringify({
  schema:'projector-note-anchors-v1',sourceAbc:source,slides:[1,2].map(occurrence=>({
   id:'verse-'+occurrence,bar:1,occurrence,sourceChar:13,lines:['Line '+occurrence],
   lineAnchors:[{line:0,bar:1,occurrence,sourceChar:13}]
  }))
 })};
 const timeline={ok:true,duration:4000,entries:[1,2].map((occurrence,i)=>({
  bar:1,occurrence,milliseconds:i*2000,timingEvents:[{startChar:13,milliseconds:i*2000+300}]
 }))};
 const deck=P.buildDeck({title:'Synthetic song',fields,source,timeline,sourceId:'text'});
 assert.equal(deck.followable,true);
 assert.deepEqual(Array.from(deck.slides,s=>s.lineCues[0].startMilliseconds),[300,2300]);
 assert.match(deck.sourceLabel,/følger ABC/);
 const stale=P.buildDeck({title:'Synthetic song',fields,source:source+'E',timeline,sourceId:'text'});
 assert.equal(stale.followable,false);
 assert.equal(stale.sourceKind,'chord-sheet','stale authored cues cannot displace the ordinary song text');
});

test('linked note anchors and legacy bar anchors are valid chord-sheet lyric sources',async()=>{
 const code=await readFile(new URL('src/projector.js',base),'utf8'),P={};
 runInNewContext(code,{exports:P,require:id=>id.endsWith('projector-sources.js')?
  {listSources:()=>[]}:{describe:()=>({rows:[]})}});
 const source='X:1\nK:C\n|: C D :|\nw: Unanchored words';
 const timeline={ok:true,duration:4000,entries:[1,2].map((occurrence,i)=>({
  bar:1,occurrence,milliseconds:i*2000,timingEvents:[{startChar:13,milliseconds:i*2000+300}]
 }))};
 const slides=[1,2].map(occurrence=>({bar:1,occurrence,sourceChar:13,lines:['Line '+occurrence],
  lineAnchors:[{line:0,bar:1,occurrence,sourceChar:13}]}));
 const wiki={getTiddlerText:title=>title==='Sync cues'?JSON.stringify({
  schema:'projector-note-anchors-v1',sourceAbc:source,slides
 }):''};
 const args={title:'Synthetic song',source,timeline,sourceId:'text',wiki};
 const linked=P.buildDeck({...args,fields:{'repertoire-projector-slides-source':'Sync cues'}});
 assert.ok(P.timedLyrics(linked));
 assert.deepEqual(Array.from(linked.slides,s=>s.lineCues[0].startMilliseconds),[300,2300]);
 assert.equal(P.lineAt(linked.slides[1],2400),0);
 assert.equal(P.lineAt(linked.slides[0],250),-1);
 const legacy=P.buildDeck({...args,fields:{'repertoire-projector-slides':JSON.stringify({
  slides:[1,2].map(occurrence=>({bar:1,occurrence,lines:['Line '+occurrence],
   lineAnchors:[{line:0,bar:1,occurrence}]}))
 })}});
 assert.ok(P.timedLyrics(legacy));
 assert.deepEqual(Array.from(legacy.slides,s=>s.lineCues[0].startMilliseconds),[0,2000]);
 const unclocked=P.buildDeck({...args,timeline:null,fields:{'repertoire-projector-slides-source':'Sync cues'}});
 const stale=P.buildDeck({...args,source:source+' changed',fields:{'repertoire-projector-slides-source':'Sync cues'}});
 const raw=P.buildDeck({...args,fields:{}});
 for(const deck of [unclocked,stale,raw]){
  assert.equal(deck.followable,false);
  assert.equal(deck.slides.length,0);
 }
});

test('TiddlyWiki Jingle plays its bass line once, on a bass',async()=>{
 const [tune]=JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../editions/shared/jingle.json',import.meta.url),'utf8'));
 const mix=JSON.parse(tune['abc-accompaniment']);
 assert.equal(mix.bassSource,'voice:5');assert.equal(mix.voiceSettings[5].instrument,32);assert.equal(mix.voiceSettings[4].muted,true);
});
