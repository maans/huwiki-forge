import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {FixtureDOMParser as DOMParser} from './helpers/xml-fixture-dom.mjs';
const file=rel=>readFileSync(new URL(rel,import.meta.url),'utf8');
const pkg=JSON.parse(file('../plugins/musescore-import/dist/plugin.json'));
const embedded=JSON.parse(pkg.text).tiddlers;
const percussion={};
runInNewContext(file('../plugins/musescore-import/src/percussion.js'),{exports:percussion});
const converter={};
runInNewContext(file('../plugins/musescore-import/src/converter.js'),{exports:converter,DOMParser,require:()=>percussion});
const abc={exports:{}};
runInNewContext(embedded[pkg.title+'/abcjs.js'].text,{module:abc,exports:abc.exports,window:{}});
const chord=(pitch,duration='quarter',ornament='')=>'<Chord>'+ornament+'<durationType>'+duration+'</durationType><Note><pitch>'+pitch+'</pitch></Note></Chord>';
const voice=contents=>'<voice>'+contents+'</voice>';
const measure=(...layers)=>'<Measure>'+layers.map(voice).join('')+'</Measure>';
const location=delta=>'<location><fractions>'+delta+'</fractions></location>';
const repeat='<MeasureRepeat><durationType>measure</durationType><duration>4/4</duration><subtype>1</subtype></MeasureRepeat>';
function play(measures){
 const model=converter.parseMuse('<museScore><Score><Staff id="1">'+measures.join('')+'</Staff></Score></museScore>','timing.mscx');
 const ids=model.staves[0].voices.map(v=>v.id);
 const result=converter.renderABC(model,ids,1,measures.length,{});
 const tune=abc.exports.parseOnly(result.abc)[0];
 assert.equal(tune.warnings,undefined);
 return {tune,audio:tune.setUpAudio({chordsOff:true})};
}

test('a MuseScore staff repeat retains the offbeats in an omitted layer, but respects an explicitly written layer',()=>{
 const drums=location('1/4')+chord(44)+location('1/4')+chord(44);
 const {audio}=play([measure(chord(60,'whole'),drums), measure(repeat), measure(repeat),measure(repeat,chord(48,'whole'))]);
 assert.equal(audio.totalDuration,4);
 const hits=Array.from(audio.tracks[1].filter(n=>n.cmd==='note'&&n.volume>0),n=>[n.pitch,n.start,n.duration]);
 assert.deepEqual(hits,[[44,.25,.25],[44,.75,.25],[44,1.25,.25],[44,1.75,.25],[44,2.25,.25],[44,2.75,.25],[48,3,1]]);
});

test('acciaccaturas stay attached to the principal note and leave the next measure on its downbeat',()=>{
 const {tune,audio}=play([measure(chord(71,'eighth','<acciaccatura/>')+chord(72,'whole')),measure(chord(74,'whole'))]);
 assert.equal(audio.totalDuration,2);
 const [first,second]=tune.lines.flatMap(l=>l.staff?.[0].voices[0]||[]).filter(e=>e.el_type==='note');
 assert.equal(first.gracenotes[0].acciaccatura,true);
 assert.equal(first.midiGraceNotePitches[0].pitch,71);
 assert.equal(first.midiPitches[0].pitch,72);
 assert.equal(first.duration,1);
 assert.equal(second.midiPitches[0].start,1);
});

test('a backward location for a chord symbol does not introduce a spurious gap in the sounding voice',()=>{
 const harmony='<Harmony><root>14</root></Harmony>';
 const {audio}=play([measure(chord(60,'half')+location('-1/4')+harmony+location('1/4')+chord(62,'half'))]);
 const music=Array.from(audio.tracks[0].filter(n=>n.cmd==='note'&&n.volume>0),n=>[n.pitch,n.start,n.duration]);
 assert.deepEqual(music,[[60,0,.5],[62,.5,.5]]);
});

test('an 8va span preserves written note positions, shifts every voice on its staff, and ends on the original beat',()=>{
 const start='<Spanner type="Ottava"><Ottava><subtype>8va</subtype></Ottava><next><location><measures>1</measures></location></next></Spanner>';
 const end='<Spanner type="Ottava"><prev><location><measures>-1</measures></location></prev></Spanner>';
 const {tune,audio}=play([
  measure(chord(60,'half')+start+chord(62,'half'),chord(48,'half')+chord(50,'half')),
  measure(chord(64,'half')+end+chord(65,'half'),chord(52,'half')+chord(53,'half'))
 ]);
 assert.deepEqual(Array.from(audio.tracks[0].filter(n=>n.cmd==='note'),n=>n.pitch),[60,74,76,65]);
 assert.deepEqual(Array.from(audio.tracks[1].filter(n=>n.cmd==='note'),n=>n.pitch),[48,62,64,53]);
 const printed=tune.lines.flatMap(l=>l.staff?.[0].voices[0]||[]).filter(e=>e.el_type==='note');
 assert.deepEqual(Array.from(printed,e=>e.pitches[0].pitch),[0,1,2,3]);
 assert.equal(printed[1].chord.find(c=>c.name==='8va').position,'above');
 assert.equal(printed[3].chord.find(c=>c.name==='loco').position,'above');
});

test('a constant MuseScore eighth-note swing reaches the native tiddler import fields',()=>{
 const widget={};
 runInNewContext(file('../plugins/musescore-import/src/widget.js'),{exports:widget,$tw:{wiki:{getTiddlerText:()=>'$:/languages/da-DK'}},require:()=>({widget:class {}})});
 const createFields=widget['huwiki-ms-import'].prototype.createAbcFields;
 const mark=(value,scope='SystemText',unit='eighth')=>`<${scope}><swing unit="${unit}" ratio="${value}"/></${scope}>`;
 function imported(staves,style=''){
  const raw='<museScore><Score>'+style+staves.map((bars,i)=>`<Staff id="${i+1}">${bars.map(x=>measure(x)).join('')}</Staff>`).join('')+'</Score></museScore>';
  const model=converter.parseMuse(raw,'swing.mscx');
  const state={selected:model.staves.flatMap(st=>st.voices.map(v=>v.id)),start:1,end:model.totalMeasures};
  const fields=createFields.call({},model,state,'');
  return [fields['abc-swing'],model.warnings.some(w=>w.includes('Swing'))];
 }
 const music=chord(60,'whole'),g=mark(66),local=mark(66,'StaffText');
 assert.deepEqual(imported([[g+music],[music]]),['66',false]);
 assert.deepEqual(imported([[g+music,g+music],[music,music]]),['66',false]);
 assert.deepEqual(imported([[local+music],[local+music]]),['66',false]);
 assert.deepEqual(imported([[music]],'<Style><swingUnit>eighth</swingUnit><swingRatio>60</swingRatio></Style>'),['60',false]);
 assert.deepEqual(imported([[music]]),[undefined,false]);
 for(const staves of [[[local+music],[music]],[[music,g+music]],[[g+music,mark(50)+music]],[[mark(66,'SystemText','16th')+music]],[[mark(80)+music]],[[chord(60)+g+chord(62)]]]){
  assert.deepEqual(imported(staves),[undefined,true]);
 }
});

test('an ottava in a concert octave clef keeps its sound before, during and after the line',()=>{
 const start='<Spanner type="Ottava"><Ottava><subtype>8va</subtype></Ottava><next><location><fractions>1/2</fractions></location></next></Spanner>';
 const end='<Spanner type="Ottava"><prev><location><fractions>-1/2</fractions></location></prev></Spanner>';
 const staff='<Staff id="1">'+measure(chord(48)+start+chord(48,'half')+end+chord(48))+'</Staff>';
 const part='<Part><trackName>Tenor Sax</trackName><Staff id="1"><defaultConcertClef>G8vb</defaultConcertClef></Staff></Part>';
 const model=converter.parseMuse('<museScore><Score>'+part+staff+'</Score></museScore>','tenor-ottava.mscx');
 const result=converter.renderABC(model,[model.staves[0].voices[0].id],1,1,{});
 const track=abc.exports.parseOnly(result.abc)[0].setUpAudio({chordsOff:true}).tracks[0];
 assert.deepEqual(Array.from(track.filter(n=>n.cmd==='note'),n=>n.pitch),[48,60,48]);
});

test('MuseScore dynamics, wedges and attack articulations follow note positions and survive a held-note harmony change',()=>{
 const dynamic=s=>'<Dynamic><subtype>'+s+'</subtype></Dynamic>';
 const wedge='<Spanner type="HairPin"><HairPin><subtype>0</subtype></HairPin><next><location><measures>1</measures></location></next></Spanner>';
 const close='<Spanner type="HairPin"><prev><location><measures>-1</measures></location></prev></Spanner>';
 const mark=s=>'<Articulation><subtype>artic'+s+'</subtype></Articulation>';
 const first=dynamic('p')+wedge+chord(60,'whole',mark('MarcatoAbove'))+location('-1/2')+'<Harmony><root>14</root></Harmony>';
 const second=close+dynamic('f')+chord(62,'quarter',mark('AccentBelow'))+dynamic('fp')+chord(64,'quarter',mark('StaccatoAbove'))+chord(65,'half',mark('TenutoAbove'));
 const {tune}=play([measure(first),measure(second)]);
 const notes=tune.lines.flatMap(l=>l.staff[0].voices[0]).filter(e=>e.el_type==='note');
 assert.deepEqual(Array.from(notes,e=>Array.from(e.decoration||[])),[['p','crescendo(','marcato'],[],['crescendo)','f','accent'],['staccato'],['tenuto']]);
 assert.equal(notes[3].chord[0].position,'below');assert.equal(notes[3].chord[0].name,'fp');
 assert.ok(notes[0].pitches[0].startTie);assert.ok(notes[1].pitches[0].endTie);
});
