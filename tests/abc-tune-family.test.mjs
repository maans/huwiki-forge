import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {patchMultiStaffTab} from '../scripts/abcjs-multistaff-tab-patch.mjs';
const root=new URL('../',import.meta.url),payload=JSON.parse(JSON.parse(readFileSync(new URL('plugins/abc/dist/plugin.json',root),'utf8')).text).tiddlers,P='$:/plugins/huwiki/abc/';
const cache={},$tw={Tiddler:class{constructor(...a){this.fields=Object.assign({},...a.filter(Boolean).map(x=>x.fields||x));}}};
function load(name){if(cache[name])return cache[name];const module={exports:{}};cache[name]=module.exports;runInNewContext(payload[name].text,{module,exports:module.exports,require:n=>n.startsWith(P)?load(n):{},$tw,console});return cache[name]=module.exports;}
function wiki(rows){const m=new Map(rows.map(f=>[f.title,new $tw.Tiddler(f)]));return {getTiddler:n=>m.get(n),tiddlerExists:n=>m.has(n),addTiddler:t=>m.set(t.fields.title,t),getModificationFields:()=>({}),
 getTiddlersWithTag:t=>[...m.values()].filter(x=>(x.fields.tags||[]).includes(t)).map(x=>x.fields.title),getTiddlerLinks:n=>[...String(m.get(n)?.fields.text||'').matchAll(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g)].map(x=>x[1]),
 getTiddlerAsJson:n=>JSON.stringify(m.get(n).fields),filterTiddlers:()=>[]};}
const abc='X:1\nK:C\n"C"C4|',plain=x=>JSON.parse(JSON.stringify(x));
const rows=()=>[{title:'Blue Monk','abc-source':abc,tags:['ABC'],text:'[[sax|Blue Monk · Sax]] [[EG Blues]]'},{title:'Blue Monk · Sax','abc-source':abc},{title:'EG Blues','abc-source':abc},
 {title:'Min udgave','abc-source':abc,tags:['ABC','Blue Monk'],caption:'Live','repertoire-audio':'live.mp4'},{title:'live.mp4',type:'video/mp4',_canonical_uri:'./live.mp4'},{title:'$:/huwiki/abc/recording-sync/Min%20udgave'},
 {title:'Blue Monk.pdf',type:'application/pdf',tags:['Blue Monk']},{title:'Huskeseddel',tags:['Blue Monk']}];
test('a score or PDF tagged with the tune is a view of it',()=>{
 const w=wiki(rows()),choices=plain(load(P+'song-views.js').choices(w,w.getTiddler('Blue Monk').fields));
 assert.deepEqual(choices.map(c=>[c.kind,c.label,c.abcSource||c.source||'']),[['notation','Noder (ABC)',''],['notation','Live','Min udgave'],['pdf','Blue Monk.pdf','Blue Monk.pdf'],['bass','Akkordark til bas',''],['grips','Akkordgreb','']]);
});
test('a tune moves to another wiki with its views, parts, recordings and bars, and nothing else',()=>{
 const w=wiki(rows()),F=load(P+'tune-family.js'),all=['Blue Monk','Min udgave','live.mp4','$:/huwiki/abc/recording-sync/Min%20udgave','Blue Monk.pdf','Blue Monk · Sax'];
 assert.deepEqual(plain(F.parts(w,'Blue Monk')),all);
 assert.deepEqual(JSON.parse(F.complete(w,w.getTiddlerAsJson('Blue Monk'))).map(t=>t.title),all);
 assert.equal(F.complete(w,w.getTiddlerAsJson('EG Blues')),null,'a tune of one tiddler is dragged as before');assert.equal(F.complete(w,w.getTiddlerAsJson('Huskeseddel')),null);assert.equal(F.complete(w,''),null);
});
test('a tune is put under another with an ordinary tag, and taken away again',()=>{
 const w=wiki(rows()),F=load(P+'tune-family.js'),tags=()=>plain(w.getTiddler('Min udgave').fields.tags);
 F.showUnder(w,'Min udgave','EG Blues');assert.deepEqual(tags(),['ABC','EG Blues']);assert.deepEqual(plain(F.viewOf(w,'Min udgave')),['EG Blues']);
 F.showUnder(w,'Min udgave','');assert.deepEqual(tags(),['ABC']);assert.equal(F.showUnder(w,'Min udgave','Findes ikke'),false);
});
test('the reader shows the scores kept in the tune itself, also after a rebuild',()=>{
 assert.match(payload[P+'score-reader.js'].text,/abc-score-views/);const vendor=payload[P+'vendor/abcjs.js'].text;assert.match(vendor,/huwAllVoices/);assert.equal(patchMultiStaffTab(vendor),vendor);
});
