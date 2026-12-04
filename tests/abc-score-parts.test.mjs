import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const G={},P={},module={exports:{}};
const root=new URL('../plugins/abc/',import.meta.url),plugin=JSON.parse(readFileSync(new URL('dist/plugin.json',root),'utf8'));
runInNewContext(JSON.parse(plugin.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text,{module,exports:module.exports});const ABC=module.exports;
runInNewContext(readFileSync(new URL('src/staff-groups.js',root),'utf8'),{exports:G});
runInNewContext(readFileSync(new URL('src/score-parts.js',root),'utf8'),{exports:P,require:()=>G});
const source=readFileSync(new URL('./fixtures/alone-together.abc',import.meta.url),'utf8');
const audio=s=>JSON.stringify(ABC.parseOnly(s)[0].setUpAudio({chordsOff:true}),(k,v)=>['startChar','endChar'].includes(k)?undefined:v);
test('Alone Together keeps all its music and supports instrument subsets including piano and drums',()=>{
 assert.equal(P.select(source,G.voiceOrder(source)),source);
 for(const ids of [['1','2'],['3','4','5'],['6','7','8','9','10'],['1','8']]){
  const result=P.select(source,ids);assert.deepEqual(Array.from(G.voiceOrder(result)),ids);
  const original=JSON.parse(audio(source)),subset=JSON.parse(audio(result));
  const musical=tracks=>JSON.parse(JSON.stringify(tracks,(k,v)=>k==='channel'?undefined:v));assert.deepEqual(musical(subset.tracks),musical(ids.map(id=>original.tracks[Number(id)-1])));
 }
 assert.match(P.select(source,['6','7','9','10']),/%%score .*\{6 \|7\}.*\(9 10\)/);
});
test('written and concert views keep pitch, duration and MIDI instruments identical',()=>{
 for(const mode of ['concert','written'])assert.equal(audio(P.notation(ABC,source,mode)),audio(source));
 const written=P.notation(ABC,source,'written');assert.match(written,/V:1[^\n]*score=_B/);assert.match(written,/V:5[^\n]*score=_E octave=1/);
});
function staffPitches(raw,index){return ABC.parseOnly(raw)[0].lines.flatMap(line=>(line.staff&&line.staff[index]?line.staff[index].voices:[]).flatMap(voice=>voice.flatMap(e=>(e.pitches||[]).map(p=>p.pitch))));}
test('concert tenor and bass read an octave higher with an explicit octave clef and unchanged sound',()=>{
 const concert=P.notation(ABC,source,'concert');
 assert.match(concert,/V:4[^\n]*clef=treble-8[^\n]*octave=1/);
 assert.match(concert,/V:8[^\n]*clef=bass-8[^\n]*octave=1/);
 assert.match(concert,/V:5 name="Barytonsax" clef=bass\n/,'Baritone uses concert bass clef, without an artificial octave shift');
 for(const index of [3,7])assert.deepEqual(staffPitches(concert,index),staffPitches(source,index).map(p=>p+7));
 for(const index of [0,1,2,4,5,6,8])assert.deepEqual(staffPitches(concert,index),staffPitches(source,index));
 assert.equal(audio(concert),audio(source));
 assert.equal(P.notation(ABC,concert,'concert'),concert,'Repeated rendering never adds a second octave');
});
test('written tenor and baritone retain ordinary treble clefs and their Bb/Eb transposition',()=>{
 const written=P.notation(ABC,source,'written');
 assert.match(written,/V:4[^\n]*clef=treble score=_B octave=1 transpose=-14/);
 assert.match(written,/V:5[^\n]*clef=treble score=_E octave=1 transpose=-21/);
 assert.match(written,/V:8[^\n]*clef=bass-8[^\n]*octave=1/);
 assert.equal(audio(written),audio(source));
});
test('octave reading survives instrument selection without changing piano or percussion',()=>{
 for(const ids of [['4'],['8'],['4','8'],['3','4','5','8','9','10']]){
  const subset=P.select(source,ids);assert.equal(audio(P.notation(ABC,subset,'concert')),audio(subset));
 }
});


