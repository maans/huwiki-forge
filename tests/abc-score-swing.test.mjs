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

test('MuseScore dynamics shape written and generated parts through repeats and on held notes',()=>{
 const source=chart.replace('M:4/4','% MuseScore expression\nM:4/4').replace('C4 |: "E7"C4 | C4 :| C4 |','!p!!<(!C4- |: !<)!!f!C4 | "_fp"!marcato!D4 :| !mf!.D4 |')
  .replace('"C7"C,2 z2 |:', '"C7"!p!C,2 z2 |:').replace('"G7"z G,','"G7"!ff!z G,');
 const tune=ABC.parseOnly(source)[0],seq=C.prepare(ABC,tune,source,cfg,true,{}).tune.setUpAudio({chordsOff:true});
 const curve=seq.huwabcExpression['voice:0'],expression=load(prefix+'score-expression.js');
 assert.equal(curve[0].time,0);
 assert.ok(expression.valueAt(curve,.5)>expression.valueAt(curve,0));
 assert.ok(expression.valueAt(curve,.5)<expression.valueAt(curve,1));
 const fp=seq.tracks[0].filter(n=>n.cmd==='note'&&n.pitch===62&&n.volume);
 assert.ok(fp[0].huwabcDryVelocity>80&&fp[0].gap>0);
 assert.ok(expression.valueAt(curve,fp[0].start)>.99&&expression.valueAt(curve,fp[0].start+.06)<.7);
 assert.equal(seq.huwabcExpression['score:bass:4'],seq.huwabcExpression['voice:4']);
 assert.equal(seq.tracks[0].filter(n=>n.cmd==='note').at(-1).gap,.5);
 const log=[],param={setValueAtTime:(value,time)=>log.push(['set',value,time]),linearRampToValueAtTime:(value,time)=>log.push(['ramp',value,time])};
 expression.schedule(param,curve,2,12,1);
 assert.deepEqual(log[0],['set',expression.valueAt(curve,.5),12]);
 assert.ok(log.some(([kind,,at])=>kind==='ramp'&&at===13));
});

test('an exhausted native ABCJS hairpin cannot silence a written attack or add a new one on a rest',()=>{
 const source='X:1\nM:4/4\nL:1/4\n% MuseScore expression\nK:C\n!p!C2 z2 |';
 const tune=ABC.parseOnly(source)[0];tune.setUpAudio({chordsOff:true});
 const expression=load(prefix+'score-expression.js'),plan=expression.compile(tune,source)[0];
 const zero=start=>({cmd:'note',pitch:60,start,duration:.5,volume:0});
 const written=zero(0),rest=zero(.5),mutedBacking=zero(0);
 expression.apply([written,rest],plan,false);expression.apply([mutedBacking],plan,true);
 assert.equal(written.volume,49);assert.equal(rest.volume,0);assert.equal(mutedBacking.volume,0);
});

test('a swung forte-piano waits for the delayed offbeat attack before decaying',()=>{
 const source='X:1\nM:4/4\nL:1/8\n% MuseScore expression\nK:C\nz7 "_fp"C-|C8|';
 const tune=ABC.parseOnly(source)[0],seq=C.prepare(ABC,tune,source,{},true,{}).tune.setUpAudio({chordsOff:true});
 const mixer=load(prefix+'reserve-mixer.js'),expression=load(prefix+'score-expression.js');
 const aligned=mixer.alignSwingExpression(seq,66,4,0),points=aligned.huwabcExpression['voice:0'];
 assert.equal(mixer.alignSwingExpression(aligned,66,4,0),aligned);
 assert.equal(mixer.alignSwingExpression(seq,50,4,0),seq);
 assert.equal(seq.huwabcExpression['voice:0'][1].time,.875);
 assert.ok(Math.abs(points[1].time-.915)<1e-8);
 assert.ok(Math.abs(points[2].time-.960)<1e-8);
 assert.equal(expression.valueAt(points,points[1].time),96/80);
 assert.equal(expression.valueAt(points,points[2].time),49/80);
});

test('backing sound choices change independent channels and preserve the sounds of scored parts',()=>{
 const programs=t=>[...new Set(t.filter(e=>e.cmd==='note').map(e=>e.instrument))];
 const settings={...cfg,bassInstrument:122,chordInstrument:93,drumSound:56};
 for(const [bassSource,override,expected] of [['style',null,32],['voice:4',null,32],['voice:4',0,0]]){
  const seq=play(chart,{...settings,bassSource,voiceSettings:override===null?{}:{4:{instrument:override}}});
  assert.deepEqual(programs(seq.tracks[4]),[expected]);
  assert.deepEqual(programs(seq.tracks.find(t=>t.huwabcPart==='score:bass:4')),[expected]);
  assert.deepEqual(programs(seq.tracks.find(t=>t.huwabcPart==='score:chords:1')),[26]);
  assert.deepEqual(programs(seq.tracks.find(t=>t.huwabcPart==='score:chords:2')),[0]);
 }
 const source='X:1\nT:Test\nM:4/4\nL:1/4\nK:C\n"C"CDEF | "G"G4 |';
 let c=C.withBackingSound(C.clean({enabled:true,style:'auto'}),'bassInstrument',122);
 c=C.withBackingSound(c,'chordInstrument',93);c=C.withBackingSound(c,'drumSound',56);
 const sound=C.resolve(c,source,{});
 assert.equal(sound.style,'auto');assert.equal(sound.bassInstrument,122);assert.equal(sound.chordInstrument,93);
 const audio=C.prepare(ABC,ABC.parseOnly(source)[0],source,c,true,{}).tune.setUpAudio({});
 const channel=k=>audio.tracks.find(t=>t.huwabcPart===k);
 assert.deepEqual(programs(channel('bassVolume')),[122]);
 assert.deepEqual(programs(channel('chordVolume')),[93]);
 assert.deepEqual(programs(channel('drumVolume')),[128]);
 assert.ok(channel('drumVolume').filter(e=>e.cmd==='note').every(e=>e.pitch===56));
 assert.ok(channel('metronomeVolume').some(e=>e.cmd==='note'&&e.pitch!==56));
});
