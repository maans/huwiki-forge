import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const G={},P={},module={exports:{}};
const root=new URL('../plugins/abc/',import.meta.url),plugin=JSON.parse(readFileSync(new URL('dist/plugin.json',root),'utf8'));
runInNewContext(JSON.parse(plugin.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text,{module,exports:module.exports});const ABC=module.exports;
runInNewContext(readFileSync(new URL('src/staff-groups.js',root),'utf8'),{exports:G});
const instrumentView={},transpose={};
runInNewContext(readFileSync(new URL('src/instrument-view.js',root),'utf8'),{exports:instrumentView,require:()=>({})});
runInNewContext(JSON.parse(plugin.text).tiddlers['$:/plugins/huwiki/abc/transpose.js'].text,{exports:transpose});
runInNewContext(readFileSync(new URL('src/score-parts.js',root),'utf8'),{exports:P,require:id=>({'staff-groups.js':G,'instrument-view.js':instrumentView,'transpose.js':transpose}[id.split('/').at(-1)])});
const source=readFileSync(new URL('./fixtures/alone-together.abc',import.meta.url),'utf8');
const audio=(s,chordsOff=true)=>JSON.stringify(ABC.parseOnly(s)[0].setUpAudio({chordsOff}),(k,v)=>['startChar','endChar'].includes(k)?undefined:v);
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



test('A tenor part imported from a concert octave clef keeps the exact pitch in written view',()=>{
 const raw='X:1\nM:4/4\nL:1/4\nV:1 name="Tenor Sax" clef=treble-8\nV:2 name="Bass" clef=bass-8\nK:C\nV:1\nC D E F |\nV:2\nG, A, B, C |';
 const written=P.notation(ABC,raw,'written');
 assert.match(written,/V:1 name="Tenor Sax" clef=treble score=_B transpose=-14/);
 assert.equal(audio(written),audio(raw));
 assert.deepEqual(staffPitches(written,0),staffPitches(raw,0).map(p=>p+1));
});

test('part notation retains octave-line playback in transposed, octave-clef and untransposed voices',()=>{
 const raw='X:1\nM:4/4\nL:1/4\nV:A name="Alto Sax" clef=treble\nV:T name="Tenor Sax" clef=treble-8\nV:P name="Piano" clef=treble\nV:B name="Bass" clef=bass\nK:C\n'+
  '[V:A]"^[I:MIDI transpose 66]"C [I:MIDI transpose 12] C C [I:MIDI transpose 0] C | % [I:MIDI transpose 55]\n'+
  '[V:T]C [I:MIDI transpose 0] C C [I:MIDI transpose -12] C |\n'+
  '[V:P]C [I:MIDI transpose 12] C C [I:MIDI transpose 0] C |\n'+
  '[V:B]C [I:MIDI transpose 12] C C [I:MIDI transpose 0] C |';
 for(const mode of ['concert','written']){
  const projected=P.notation(ABC,raw,mode);
  assert.equal(audio(projected),audio(raw));
  assert.match(projected,/\^\[I:MIDI transpose 66\]/);
  assert.match(projected,/% \[I:MIDI transpose 55\]/);
 }
 const tenor=P.select(raw,['T']);
 assert.equal(audio(P.notation(ABC,tenor,'written')),audio(tenor));
});

test('Embedded score eyes keep excerpt bars, grand staves and original group names together',()=>{
 const load=(name,exports,dependencies={})=>runInNewContext(readFileSync(new URL('src/'+name,root),'utf8'),{exports,require:id=>dependencies[id.split('/').at(-1)]});
 const state={},embedded={};
 load('mixer-visibility.js',state);
 let stored=null;
 const memory={read:()=>stored,save:(wiki,title,value)=>{assert.equal(title,'Noder');stored=JSON.parse(JSON.stringify(value));}};
 load('embedded-score-view.js',embedded,{'staff-groups.js':G,'score-parts.js':P,'mixer-visibility.js':state,'print-selection.js':memory});
 const raw='X:1\nM:4/4\nL:1/4\n%%score [ S ] [ { R | L } B ]\nV:S name="Sax"\nV:R name="Klaver"\nV:L clef=bass\nV:B name="Bas" clef=bass\nK:C\n[V:S]C4|D4|E4|\n[V:R]G4|A4|B4|\n[V:L]C,4|D,4|E,4|\n[V:B]C,,4|D,,4|E,,4|';
 const fields={title:'Noder','abc-staff-groups':JSON.stringify({version:1,groups:{Trio:{bracket:true}},order:['Trio'],assignments:{S:'',R:'Trio',B:'Trio'}})};
 const packed=JSON.parse(plugin.text).tiddlers;
 const planner={},excerpt={};
 runInNewContext(packed['$:/plugins/huwiki/abc/repeat-plan.js'].text,{exports:planner});
 runInNewContext(packed['$:/plugins/huwiki/abc/score-excerpt.js'].text,{exports:excerpt,require:()=>planner});
 const selectedBars=excerpt.build(ABC,raw,{start:2,count:1}).source;
 const adapter=embedded.create(raw,selectedBars,fields),model=adapter.getScoreView();
 assert.deepEqual(Array.from(model.voices,v=>v.key),['part:S','part:R','part:R','part:B']);
 assert.equal(model.groups[0].label,'Trio');
 for(const [key,indices] of [['part:R',[1,2]],['group:Trio',[1,2,3]]]){
  const projected=adapter.cycle(key),voices=planner.collect(ABC.parseOnly(projected.source)[0]).voices;
  assert.deepEqual(Array.from(G.voiceOrder(projected.source)),indices.map(i=>'huw'+i));
  assert.ok(voices.every(v=>v.measures.length===1),'the selected bar stays an excerpt');
  const first=adapter.getScoreView().parts[0];assert.equal(first.visible,false);
  adapter.cycle(key);assert.equal(adapter.cycle(key),null,'normal restores the original excerpt');
 }
 const savedView=embedded.create(raw,selectedBars,fields,{},'Noder');
 savedView.cycle('part:R');
 assert.deepEqual(stored.voiceIds,['R','L'],'store both original piano staff IDs, not excerpt voice numbers');
 assert.equal(stored.scoreMode,'concert');
 const reopened=embedded.create(raw,selectedBars,fields,{},'Noder');
 assert.deepEqual(Array.from(G.voiceOrder(reopened.projection().source)),['huw1','huw2']);
 reopened.cycle('part:R');
 assert.deepEqual(stored.voiceIds,['S','B']);
 reopened.cycle('part:R');assert.equal(stored,null);
});

test('embedded ensemble uses the same default section names as its full reader until the score has custom groups',()=>{
 const load=(name,exports,dependencies={})=>runInNewContext(readFileSync(new URL('src/'+name,root),'utf8'),{exports,require:id=>dependencies[id.split('/').at(-1)]});
 const state={},embedded={};
 const saved={modes:{'group:Trompeter':'hidden'},scoreMode:'concert',voiceIds:['AS1'],baseVoiceIds:['AS1','TP1','TP2']};
 load('mixer-visibility.js',state);
 load('embedded-score-view.js',embedded,{'staff-groups.js':G,'score-parts.js':P,'mixer-visibility.js':state,'print-selection.js':{read:()=>saved,save(){}}});
 const raw='X:1\nM:4/4\nL:1/4\n%%score [ AS1 ] [ TP1 | TP2 ]\nV:AS1 name="Alto"\nV:TP1 name="Trumpet 1"\nV:TP2 name="Trumpet 2"\nK:C\n[V:AS1] C4|\n[V:TP1] E4|\n[V:TP2] G4|';
 const fields={'abc-ensemble-data':'model'};
 const wiki={getTiddlerText:()=>JSON.stringify({parts:[{id:'AS1',section:'saxes'},{id:'TP1',section:'trumpets'},{id:'TP2',section:'trumpets'}]})};
 const view=embedded.create(raw,raw,fields,wiki,'Band');
 assert.deepEqual(Array.from(G.voiceOrder(view.projection().source)),['AS1']);
 assert.deepEqual(Array.from(view.getScoreView().groups,g=>g.label),['Saxofoner','Trompeter']);
 assert.equal(view.cycle('group:Trompeter'),null);
 fields['abc-staff-groups']=JSON.stringify({version:1,groups:{Blæsere:{bracket:true}},order:['Blæsere'],assignments:{AS1:'',TP1:'Blæsere',TP2:'Blæsere'}});
 const custom=embedded.create(raw,raw,fields,wiki,'Band');
 assert.deepEqual(Array.from(custom.getScoreView().groups,g=>g.label),['Blæsere']);
 assert.equal(custom.projection(),null);
});

function visibleParts(raw){
 const tune=ABC.parseOnly(raw)[0];
 return tune.lines.filter(line=>line.staff).map(line=>line.staff.map(staff=>({
  key:staff.key.root+staff.key.acc+(staff.key.mode||''),
  notes:staff.voices.flat().flatMap(event=>(event.pitches||[]).map(p=>p.name)),
  chords:staff.voices.flat().flatMap(event=>(event.chord||[]).filter(chord=>chord.position==='default').map(chord=>chord.name))
 })));
}
test('each instrument has its own written key and capo shapes without changing another part or any audio',()=>{
 const raw='X:1\nM:4/4\nL:1/4\nV:F name="Flute" clef=treble\nV:G name="Guitar" clef=treble\nV:P name="Piano" clef=treble\nK:C\n[V:F]"C"C D E F|\n[V:G]"C/E"C D E F|\n[V:P]"C"E F G A|';
 const next=P.notation(ABC,raw,'concert',{F:{id:'bbwind'},G:{id:'source',capo:3,transpose:1}});
 assert.equal(audio(next),audio(raw));assert.equal(audio(next,false),audio(raw,false));
 const parts=visibleParts(next)[0],before=visibleParts(raw)[0];
 assert.equal(parts[0].key,'D');assert.equal(parts[0].notes[0],'D');assert.equal(parts[0].chords[0],'D');
 assert.equal(parts[1].key,'Bb');assert.equal(parts[1].notes[0],'B,');assert.equal(parts[1].chords[0],'B♭/D');
 assert.deepEqual(parts[2],before[2]);
 for(const capo of [1,2,3,4,5,6,7,8])assert.equal(audio(P.notation(ABC,raw,'concert',{G:{id:'source',capo}})),audio(raw));
});
test('explicit instrument profiles start from sounding pitch despite imported voice score, octave and transpose attributes',()=>{
 for(const attrs of ['transpose=-2','octave=1','score=_B transpose=-2','score=_B octave=1 transpose=-14','clef=treble-8']){
  const raw='X:1\nM:4/4\nL:1/4\nV:A '+attrs+'\nK:C\n[V:A]"C"C D E F|';
  const sounding=JSON.parse(audio(raw)).tracks[0].filter(event=>event.cmd==='note').map(event=>event.pitch);
  for(const id of ['c','bbwind','tenor','horn','piccolo']){
   const view={id,capo:2,transpose:1},next=P.notation(ABC,raw,'written',{A:view});
   assert.equal(audio(next),audio(raw),attrs+' / '+id);
   const written=JSON.parse(audio(next.replace(/\btranspose=-?\d+/g,'transpose=0'))).tracks[0].filter(event=>event.cmd==='note').map(event=>event.pitch);
   assert.deepEqual(written,sounding.map(p=>p+instrumentView.profiles[id].semitones-1),attrs+' / '+id+' actual written pitches');
  }
 }
});
test('an implicit single voice supports capo and preserves annotations, rests, timing and source',()=>{
 const raw='X:1\nM:4/4\nL:1/4\nK:C\n"^Keep this""C"C D z2 | "G/B"E F G A |';
 const next=P.notation(ABC,raw,'concert',{__single:{id:'c',capo:2}});
 assert.equal(audio(next),audio(raw));assert.equal(audio(next,false),audio(raw,false));
 assert.match(next,/"\^Keep this"/);assert.match(next,/"Bb"/);assert.match(next,/"F\/A"/);
 assert.deepEqual(Array.from(G.voiceOrder(next)),['__single']);
 assert.equal(P.notation(ABC,raw,'concert',{}),raw);
});
test('per-instrument capo preserves later MIDI octave instructions and repeated voice selectors',()=>{
 const raw='X:1\nM:4/4\nL:1/4\nV:G name="Guitar" clef=treble-8\nV:F name="Flute"\nK:C\n[V:G]"C"C [I:MIDI transpose 0] D E F |\n[V:F]C D E F |\n[V:G]G [I:MIDI transpose -12] A B c |\n[V:F]G A B c |';
 const next=P.notation(ABC,raw,'concert',{G:{id:'source',capo:2}});
 assert.equal(audio(next),audio(raw));
 assert.match(next,/\[I:MIDI transpose 2\]/);assert.match(next,/\[I:MIDI transpose -10\]/);
 assert.deepEqual(staffPitches(next,1),staffPitches(raw,1));
});
test('invalid per-instrument values fail safely and explicit percussion remains untransposed',()=>{
 const raw='X:1\nM:4/4\nL:1/4\nV:A name="Drum machine melody" clef=treble\nV:D name="Kit" clef=perc\nK:C\n[V:A]C D E F|\n[V:D]C D E F|';
 assert.throws(()=>P.notation(ABC,raw,'concert',{A:{id:'unknown'}}),/Ukendt instrumentvisning/);
 assert.throws(()=>P.notation(ABC,raw,'concert',{A:{capo:9}}),/Capo/);
 assert.throws(()=>P.notation(ABC,raw,'concert',{A:{transpose:12}}),/Capo/);
 const next=P.notation(ABC,raw,'concert',{A:{id:'source',capo:2},D:{id:'bbwind',capo:3}});
 assert.equal(audio(next),audio(raw));
 assert.notDeepEqual(staffPitches(next,0),staffPitches(raw,0));assert.deepEqual(staffPitches(next,1),staffPitches(raw,1));
});

test('real bass capo and tenor profiles retain chromatic pitches after an earlier accidental in the same bar',()=>{
 for(const mode of ['concert','written']){
  const next=P.notation(ABC,source,mode,{'8':{id:'source',capo:3},'4':{id:'horn',transpose:7}});
  assert.equal(audio(next),audio(source));
  assert.notDeepEqual(staffPitches(next,7),staffPitches(source,7));
 }
});
