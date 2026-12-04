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

test('concert conversion starts from written Bb/Eb source pitches, preserving sounding notes',()=>{
 const written='X:1\nM:4/4\nL:1/4\n%%score AS TP TB\nV:AS name="Alto Saxophone" clef=treble transpose=-9\nV:TP name="Trumpet" clef=treble transpose=-2\nV:TB name="Trombone" clef=bass\nK:C\nV:AS\n[K:A] A4|\nV:TP\n[K:D] D4|\nV:TB\n[K:C] C4|';
 const concert=P.notation(ABC,written,'concert');
 assert.equal(audio(concert),audio(written));assert.match(concert,/V:AS[^\n]*score=/);assert.match(concert,/V:TP[^\n]*score=/);
 assert.doesNotMatch(concert,/transpose=-(?:9|2)\b/);
 assert.equal(P.notation(ABC,written,'written'),written);
});
