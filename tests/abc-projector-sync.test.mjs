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
 assert.equal(dist.version,'0.3.120');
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
