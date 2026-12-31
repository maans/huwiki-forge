/*\
title: $:/plugins/huwiki/abc/notation.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var model=require('$:/plugins/huwiki/abc/editor-model.js');
var Spelling=require('$:/plugins/huwiki/abc/minor-spelling.js');
function shift(clef){if(clef&&clef.transpose)return Number(clef.transpose);return clef&&/-8/.test(clef.type)?-12:clef&&/\+8/.test(clef.type)?12:0;}
function target(c){if(c.lowerOctave)return 'treble-8';if(c.notation==='source')return null;if(c.notation==='guitar')return 'treble-8';if(c.notation==='bass')return 'bass-8';if(['guitar','dropd','dadgad','openg'].includes(c.preset)||c.notes.length===6)return 'treble-8';if(['bass','bass5'].includes(c.preset))return 'bass-8';if(['mandolin','ukulele','violin','tenorbanjo','irishbanjo','banjo5','charango'].includes(c.preset))return 'treble';return null;}
// An ordinary treble melody read as a guitar part keeps its written octave.
function sourceShift(clef,lowerOctave){
 var semitones=shift(clef);
 return lowerOctave&&clef.type==='treble'&&semitones===0?-12:semitones;
}
function project(abc,tune,c,active){
 Spelling.apply(tune);
 var type=active&&target(c);if(!type)return;
 tune._huwabcNotationProjected=true;
 tune._huwabcLowerTreble=!!c.lowerOctave;
 var template=abc.parseOnly('X:1\nK:C clef='+type+'\nC')[0].lines[0].staff[0].clef;
 var desired=shift(template),cache={};
 function keyFor(key){if(!key)return key;var k=(key.root||'C')+(key.acc||'')+(key.mode||'');if(!cache[k]){var t=abc.parseOnly('X:1\nK:'+k+' clef='+type+'\nC')[0];cache[k]=t.lines[0].staff[0].key;}return Object.assign({},key,{accidentals:cache[k].accidentals.map(function(a){return Object.assign({},a);})});}
 (tune.lines||[]).forEach(function(line){(line.staff||[]).forEach(function(staff){if(!staff.clef||/perc|TAB/.test(staff.clef.type))return;
  var initial=sourceShift(staff.clef,c.lowerOctave);if(initial%12!==0)return;
  staff.clef=Object.assign({},template);staff.key=keyFor(staff.key);
  (staff.voices||[]).forEach(function(voice){var trans=initial;voice.forEach(function(ev){if(ev.el_type==='clef'){trans=sourceShift(ev,c.lowerOctave);Object.assign(ev,template);delete ev.transpose;}if(ev.el_type==='key'){var key=keyFor(ev);ev.accidentals=key.accidentals;}
   var delta=(trans-desired)/12*7;
   (ev.pitches||[]).concat(ev.gracenotes||[]).forEach(function(p){p.pitch+=delta;p.verticalPos=p.pitch-template.verticalPos;if(p.name){var raw=model.pitch(p.name);if(raw)p.name=model.step({kind:'note',pitch:raw},delta);}});
  });});
 });});
}
function link(sourceMap,tune){var rendered={};(tune.lines||[]).forEach(function(l){(l.staff||[]).filter(function(s){return !s.clef||s.clef.type!=='TAB';}).forEach(function(s){(s.voices||[]).forEach(function(v){v.forEach(function(e){if(e.abselem)rendered[e.startChar]=e.abselem;});});});});sourceMap.events.forEach(function(e){e.el.abselem=rendered[e.start];});return sourceMap;}
// Apply the same reading to the untransposed performance before repeats, MIDI
// and grace notes are expanded. Octave clefs, bass and percussion keep their register.
function lowerTreble(tune){
 function apply(clef){if(clef&&clef.type==='treble'&&shift(clef)===0)clef.type='treble-8';}
 (tune.lines||[]).forEach(function(line){(line.staff||[]).forEach(function(staff){
  apply(staff.clef);
  (staff.voices||[]).forEach(function(voice){voice.forEach(function(ev){if(ev.el_type==='clef')apply(ev);});});
 });});
 return tune;
}
// ---- The clef in the ABC text ----
// The voices that carry a clef: each V: line, or the whole score in K:.
function clefLines(source){
 var lines=String(source||'').split('\n'),voices=[],seen={},key=-1;
 lines.forEach(function(line,i){var v=/^V:\s*(\S+)(.*)$/.exec(line);if(v&&!seen[v[1]]){seen[v[1]]=1;voices.push({line:i,id:v[1],name:(/\b(?:name|nm)="([^"]*)"/.exec(v[2])||[])[1]||v[1]});}if(key<0&&/^K:/.test(line))key=i;});
 return {lines:lines,at:voices.length>1||voices.length===1&&/\bclef=/.test(lines[voices[0].line])?voices:key<0?[]:[{line:key,id:'',name:''}],key:key};
}
var CLEF=/\bclef=([^\s\]]+)|(?:^|\s)(treble|bass|alto|tenor|perc|none)([+-]8)?(?=\s|$)/;
function readClef(line){var m=CLEF.exec(line.replace(/^(?:K:\s*\S+|V:\s*\S+)/,'').replace(/"[^"]*"/g,''));return m?m[1]||m[2]+(m[3]||''):'';}
exports.clefs=function(source){
 var found=clefLines(source),own=found.key<0?'':readClef(found.lines[found.key]);
 return found.at.map(function(v){return {id:v.id,name:v.name,clef:readClef(found.lines[v.line])||own||'treble'};});
};
// Another clef for the same sound. Under a clef with a little 8 the notes are
// written an octave higher, which "octave=1" does without touching the notes.
exports.setClef=function(source,id,clef){
 var found=clefLines(source),place=found.at.filter(function(v){return v.id===id;})[0];if(!place)return source;
 var line=found.lines[place.line],eight=function(c){return /-8$/.test(c)?1:/\+8$/.test(c)?-1:0;},old=exports.clefs(source).filter(function(v){return v.id===id;})[0].clef;
 var head=/^(?:K:\s*\S+|V:\s*\S+)/.exec(line);if(!head)return source;var rest=line.slice(head[0].length),had=/\boctave=([+-]?\d+)/.exec(rest),octave=(had?Number(had[1]):0)+eight(clef)-eight(old);
 rest=rest.replace(/\s*\boctave=[+-]?\d+/,'');rest=CLEF.test(rest)?rest.replace(CLEF,function(all){return (/^\s/.test(all)?' ':'')+'clef='+clef;}):rest+' clef='+clef;
 found.lines[place.line]=head[0]+rest+(octave?' octave='+octave:'');return found.lines.join('\n');
};
exports.lowerTreble=lowerTreble;exports.project=project;exports.link=link;exports.shift=shift;
})();
