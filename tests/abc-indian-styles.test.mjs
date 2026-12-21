import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const bundled=JSON.parse(JSON.parse(readFileSync(path.join(root,'plugins/abc/dist/plugin.json'),'utf8')).text).tiddlers,cache={};
function load(name){if(cache[name])return cache[name];const module={exports:{}};cache[name]=module.exports;const local=path.join(root,'plugins/abc/src',name.split('/').at(-1));runInNewContext(existsSync(local)?readFileSync(local,'utf8'):bundled[name].text,{module,exports:module.exports,require:load,console,setTimeout,clearTimeout});return cache[name]=module.exports;}
const ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),A=load('$:/plugins/huwiki/abc/accompaniment.js');
const abc=(meter,body)=>`X:1\nT:Indian groove\nM:${meter}\nL:1/8\nQ:1/4=104\nK:C\n${body}`;
const plain=v=>JSON.parse(JSON.stringify(v));
function render(source,style,config={}){const tune=ABC.parseOnly(source)[0],cfg={...A.selectStyle(config,style),...config.override};const result=A.prepare(ABC,tune,source,cfg,false,{});return {cfg,result,audio:tune.setUpAudio({})};}
const notes=t=>(t||[]).filter(e=>e.cmd==='note'&&e.volume>0);
const part=(audio,key)=>notes(audio.tracks.find(t=>t.huwabcPart===key));
const starts=events=>[...new Set(events.map(e=>Math.round(e.start*1e6)/1e6))];
test('all requested meters show the matching Indian rhythm and fusion, but not unrelated grids',()=>{
 for(const [meter,style] of [['4/4','india-keherwa'],['3/4','india-triple'],['3/8','india-dadra'],['6/8','india-dadra'],['3+3/8','india-dadra']]){const allowed=A.compatibleStyles(abc(meter,'C3 |'));assert.ok(allowed.includes(style),meter);assert.ok(allowed.includes('india-fusion'),meter);}
 assert.ok(!A.compatibleStyles(abc('7/8','C7 |')).includes('india-fusion'));
 assert.ok(!A.compatibleStyles(abc('3/4','C6 |')).includes('india-keherwa'));
 assert.ok(A.compatibleStyles(abc('4/4','C8 | [M:6/8] C6 |')).includes('india-fusion'));
});
test('one preset click activates acoustic drone and percussion, clears old backing mutes, preserves unrelated metronome and permits later mute',()=>{
 let prior=A.clean({style:'pop',enabled:false,droneEnabled:false,droneVolume:0,metronome:true,backingModes:{drums:'mute',bass:'solo',metronome:'solo'},drumSound:38});
 for(const style of ['india-keherwa','india-triple','india-dadra','india-fusion']){const c=A.selectStyle(prior,style);assert.equal(c.style,style);assert.equal(c.enabled,true);assert.equal(c.droneEnabled,true);assert.equal(c.droneTimbre,'tanpura-recorded');assert.equal(c.droneMode,'sa-pa');assert.equal(c.droneSa,'auto');assert.equal(c.drums,'tabla-theka');assert.equal(c.drumSound,'kit');assert.equal(c.backingModes.drums,'normal');assert.equal(c.backingModes.drone,'normal');assert.equal(c.backingModes.metronome,'solo');assert.ok(c.droneVolume>0);assert.equal(c.backingModes.bass,style==='india-fusion'?'normal':'mute');assert.equal(c.backingModes.chords,style==='india-fusion'?'normal':'mute');const muted=A.clean({...c,droneEnabled:false});assert.equal(muted.droneEnabled,false,'saved manual mute must not be overridden');assert.equal(muted.backingModes.drone,'mute');}
});
test('Keharwa and Dadra use their own eighth-note cycles, triple version emphasizes three quarter-note beats, no generated bass/chords',()=>{
 for(const [meter,style,count,duration] of [['4/4','india-keherwa',8,1],['3/4','india-triple',6,.75],['6/8','india-dadra',6,.75],['3/8','india-dadra',3,.375]]){const source=abc(meter,`"C"C${count} | "G"G${count} |`),{audio}=render(source,style);const drums=part(audio,'drumVolume');assert.equal(part(audio,'bassVolume').length,0);assert.equal(part(audio,'chordVolume').length,0);assert.deepEqual(starts(drums).filter(t=>t<duration),Array.from({length:count},(_,i)=>i/8));assert.ok(drums.every(e=>[60,61,62,63,64].includes(e.pitch)));assert.ok(drums.every(e=>e.start+e.duration<=audio.totalDuration+.0001));assert.deepEqual(plain(notes(audio.tracks[0])),plain(notes(ABC.parseOnly(source)[0].setUpAudio({chordsOff:true}).tracks[0])));if(style==='india-dadra'&&meter==='6/8'){assert.ok(drums.some(e=>e.start===0&&e.pitch===64));assert.ok(!drums.some(e=>e.start===.375&&e.pitch===64));}if(meter==='3/8'){assert.ok(drums.some(e=>e.start===0&&e.pitch===64));assert.ok(!drums.some(e=>e.start>=.375&&e.pitch===64),'second half is light');}}
});
test('George fusion uses acoustic bass, broken harp harmony and a fixed drone in four, triple and compound meters',()=>{
 for(const [meter,count] of [['4/4',8],['3/4',6],['6/8',6],['3/8',3]]){let source=abc(meter,`"C"C${count} | "Dm/F"D${count} | "G7"G${count} |`);const {cfg,audio}=render(source,'india-fusion');assert.equal(cfg.bassInstrument,32);assert.equal(cfg.chordInstrument,46);assert.equal(cfg.droneSa,'auto');assert.equal(cfg.droneEnabled,true);let bass=part(audio,'bassVolume'),chords=part(audio,'chordVolume'),d=count/8;assert.ok(bass.length>=3);assert.ok(chords.length>=3);assert.ok(bass.filter(e=>e.start<d).every(e=>e.pitch%12===0),'no automatic fifths');assert.ok(bass.filter(e=>e.start>=d&&e.start<d*2).every(e=>e.pitch%12===5),'respects written F bass');assert.ok(bass.filter(e=>e.start>=d*2).every(e=>e.pitch%12===7));assert.equal(chords.length,starts(chords).length,'harp part is arpeggiated, not block chords');assert.ok(part(audio,'drumVolume').length>0);}
});
test('fusion follows actual mid-bar chord changes, short pickups and changing meters without modifying melody or tempo',()=>{
 let source=abc('4/4','G2 |: "C"C4 "F"F4 | [M:6/8] "Dm"D6 | [M:3/4] "G"G6 :| "C"C2 |');let {audio,result}=render(source,'india-fusion');let original=ABC.parseOnly(source)[0].setUpAudio({chordsOff:true});assert.equal(audio.tempo,original.tempo);assert.equal(audio.totalDuration,original.totalDuration);let bass=part(audio,'bassVolume');assert.ok(bass.some(n=>n.pitch%12===5));assert.ok(part(audio,'drumVolume').length>0);for(const n of [...bass,...part(audio,'chordVolume'),...part(audio,'drumVolume')])assert.ok(n.start>=0&&n.start+n.duration<=audio.totalDuration+.0001);assert.ok(result.bars.length>4);
});

test('custom mix keeps Indian rhythm, bass and harp patterns when the style picker is changed to Custom',()=>{
 const source=abc('6/8','"C"C6 | "Dm/F"D6 |'),tune=ABC.parseOnly(source)[0];
 const {cfg,audio}=render(source,'india-fusion');
 A.prepare(ABC,tune,source,A.selectStyle(cfg,'custom'),false,{});
 const actual=tune.setUpAudio({});
 for(const bus of ['bassVolume','chordVolume','drumVolume'])assert.deepEqual(plain(part(actual,bus)),plain(part(audio,bus)));
});

test('Keharwa and fusion remain selectable for 4/4 with embedded shorter 2/4 bars',()=>{
 const source=abc('4/4','"C"C8 | [M:2/4] "Dm/F"D4 | [M:4/4] "G"G8 | "C"C8 |');
 const allowed=A.compatibleStyles(source);
 assert.ok(allowed.includes('india-keherwa'));assert.ok(allowed.includes('india-fusion'));
 for(const style of ['india-keherwa','india-fusion']){
  const {audio,cfg}=render(source,style),drums=part(audio,'drumVolume');
  assert.equal(cfg.droneEnabled,true);
  assert.deepEqual(starts(drums).filter(t=>t>=1&&t<1.5),[1,1.125,1.25,1.375]);
  assert.ok(drums.filter(e=>e.start>=1&&e.start<1.5).every(e=>e.start+e.duration<=1.50001));
  assert.deepEqual(starts(drums).filter(t=>t>=1.5&&t<2.5),[1.5,1.625,1.75,1.875,2,2.125,2.25,2.375]);
  if(style==='india-fusion'){assert.ok(part(audio,'bassVolume').some(e=>e.start===1));assert.ok(part(audio,'chordVolume').some(e=>e.start>=1&&e.start<1.5));}
 }
});
