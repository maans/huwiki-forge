import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),prefix='$:/plugins/huwiki/abc/';
const modules=JSON.parse(JSON.parse(readFileSync(path.join(root,'plugins/abc/dist/plugin.json'))).text).tiddlers,cache={};
function load(id){
 if(cache[id])return cache[id];
 const module={exports:{}};cache[id]=module.exports;
 const file=path.join(root,'plugins/abc/src',id.split('/').at(-1));
 runInNewContext(existsSync(file)?readFileSync(file,'utf8'):modules[id].text,{module,exports:module.exports,require:load,console});
 return cache[id]=module.exports;
}
const ABC=load(prefix+'vendor/abcjs.js'),C=load(prefix+'accompaniment.js'),Parts=load(prefix+'score-parts.js');
const slash='!style=rhythm!z',bar=Array(4).fill(slash).join(' '),cfg={enabled:true,style:'score-swing'};
const chart=`X:1
T:Rhythm section
M:4/4
L:1/4
%%score H G {P | L} B D
V:H name="Horn" clef=treble
V:G name="Guitar" clef=treble-8
V:P name="Piano" clef=treble
V:L clef=bass
V:B name="Bass" clef=bass
V:D name="Drums" clef=perc
K:C
V:H
%%MIDI program 56
C4 |: "E7"C4 | C4 :| C4 |
V:G
%%MIDI program 26
"C7"F2 z2 |: "Dm7"${bar} | "G7"z [!style=rhythm!D] ${slash} z :| "N.C."${bar} |
V:P
%%MIDI program 0
"Dm7"[DFA]2 z2 |: "Dm7"${bar} | "G7"${slash} ${slash} ${slash} z :| "N.C."${bar} |
V:L
%%MIDI program 0
D,2 z2 |: ${bar} | [G,B,]2 z2 :| ${bar} |
V:B
%%MIDI program 32
"C7"C,2 z2 |: "Dm7/F"${bar} | "G7"z G, ${slash} z :| "N.C."${bar} |
V:D
%%MIDI program 128
C z C z |: C D C D | ${bar} :| C4 |
`;
const plain=v=>JSON.parse(JSON.stringify(v));
function play(source=chart,settings=cfg,live=true){
 const tune=ABC.parseOnly(source)[0],result=C.prepare(ABC,tune,source,settings,live,{scoreSwingSource:chart});
 return result.tune.setUpAudio({chordsOff:true});
}
const layers=s=>s.tracks.filter(t=>t.huwabcPart?.startsWith('score:'));
const notes=t=>Array.from(t).filter(n=>n.cmd==='note'&&n.volume>0);
const shape=t=>notes(t).map(n=>[n.start,n.duration,n.pitch,n.instrument]);
test('score swing respects written pitches, pitched slash heads, both piano hands, silences, and written drums through repeats',()=>{
 const dry=ABC.parseOnly(chart)[0].setUpAudio({chordsOff:true}),wet=play(),parts=layers(wet);
 assert.deepEqual(plain(wet.tracks.slice(0,6).map(shape)),plain(dry.tracks.map(shape)));
 assert.deepEqual(plain(parts.map(t=>t.huwabcPart)),['score:chords:1','score:chords:2','score:bass:4']);
 assert.equal(wet.totalDuration,6);
 for(const track of parts)for(const n of notes(track)){
  assert.ok(n.start>=1&&n.start<5,'opening notation and final N.C. stay free of generated notes');
  const pos=n.start%2;
  if(pos<1){assert.equal(pos,.5);assert.ok(n.duration<=.25,'mixed passages play only the uncovered third beat');}
 }
 const bass=notes(parts[2]);assert.deepEqual(bass.map(n=>n.start),[1,1.25,1.5,1.75,2.5,3,3.25,3.5,3.75,4.5]);
 assert.equal(bass[0].pitch%12,5,'inversion puts F in bass at Dm7/F');
 assert.ok(new Set(bass.slice(0,4).map(n=>n.pitch)).size>=3);
 const g=notes(parts[0]).filter(n=>n.start===1);
 assert.deepEqual(new Set(g.map(n=>n.pitch%12)),new Set([2,5,0]),'first horn markup does not override guitar Dm7');
 assert.ok(notes(parts[1]).some(n=>n.pitch>60),'piano has its own upper voicing');
});
test('selecting only a rhythm instrument reproduces its full-score swing layer; horns and drums are never doubled',()=>{
 const full=layers(play());
 for(const [ids,i] of [[['G'],0],[['P','L'],1],[['B'],2]]){
  const sub=layers(play(Parts.select(chart,ids)));
  assert.equal(sub.length,1);
  assert.deepEqual(shape(sub[0]),shape(full[i]));
 }
 for(const ids of [['H'],['D']])assert.equal(layers(play(Parts.select(chart,ids))).length,0);
 assert.equal(layers(play(chart,{...cfg,enabled:false},false)).length,0);
});
test('generated voices follow accompaniment power, the source instrument, backing bus, levels, mute and solo',()=>{
 const k='score:chords:1',gain=opts=>C.channelGain(k,{...cfg,...opts});
 assert.equal(gain({enabled:false}),0);assert.equal(gain({backingModes:{chords:'mute'}}),0);
 assert.equal(gain({voiceSettings:{1:{mode:'mute'}}}),0);
 assert.equal(gain({voiceSettings:{0:{mode:'solo'}}}),0);
 assert.ok(gain({voiceSettings:{1:{mode:'solo'}}})>0);
 assert.ok(gain({backingModes:{chords:'solo'}})>0);
 assert.equal(gain({voiceSettings:{1:{volume:50}},chordVolume:60,melodyVolume:80}),.24);
});
