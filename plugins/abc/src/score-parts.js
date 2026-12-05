/*\
title: $:/plugins/huwiki/abc/score-parts.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var G=require('$:/plugins/huwiki/abc/staff-groups.js');
function select(source,ids){
 var all=G.voiceOrder(source),wanted=new Set(ids);if(all.every(function(id){return wanted.has(id);}))return source;
 var key=/^K:[^\n]*(?:\n|$)/m.exec(source);if(!key)throw Error('ABC-kilden mangler K:.');var end=key.index+key[0].length;
 var header=source.slice(0,end).split('\n').filter(function(line){var v=/^V:\s*(\S+)/.exec(line);return !v||wanted.has(v[1]);}).join('\n');
 var body=source.slice(end),switches=[],quote=false,comment=false,lineStart=true;
 for(var i=0;i<body.length;i++){
  var c=body[i];if(c==='\n'){lineStart=true;comment=false;continue;}if(comment)continue;if(c==='%'&&!quote){comment=true;continue;}if(c==='"'&&body[i-1]!=='\\'){quote=!quote;lineStart=false;continue;}if(quote)continue;
  if((lineStart&&body.slice(i,i+2)==='V:')||body.slice(i,i+3)==='[V:'){
   var inline=c==='[',match=/^\[?V:\s*([^\s\]]+)/.exec(body.slice(i));if(match){switches.push({at:i,id:match[1]});i+=match[0].length-1;}
  }lineStart=false;
 }
 var out='',current=all[0],at=0;switches.forEach(function(v){if(wanted.has(current))out+=body.slice(at,v.at);at=v.at;current=v.id;});if(wanted.has(current))out+=body.slice(at);
 return G.project(header+out,ids);
}
function shiftFor(label){var name=String(label).toLowerCase();if(/(?:bary|bari|baritone).*sax|sax.*(?:bary|bari|baritone)/.test(name))return 21;if(/tenor.*sax|sax.*tenor|(?:bas|bass).*klar|(?:bas|bass).*clar/.test(name))return 14;if(/alto.*sax|sax.*alto|alt.*sax/.test(name))return 9;if(/trompet|trumpet|klarinet|clarinet/.test(name))return 2;if(/horn|engelsk.*horn/.test(name))return 7;return 0;}
function octaveReading(attrs,label,mode){
 var name=String(label).toLowerCase(),clef=/\bclef\s*=\s*(treble|bass)(?![\w+-])/.exec(attrs);
 if(!clef||/\bscore\s*=/.test(attrs)||/\btranspose\s*=\s*(?!0\b)-?\d+/.test(attrs))return null;
 var tenor=mode!=='written'&&/tenor.*sax|sax.*tenor/.test(name)&&clef[1]==='treble';
 var bass=/\b(?:bas|bass|contrabass|kontrabas)\b/.test(name)&&clef[1]==='bass';
 if(!tenor&&!bass)return null;
 var old=/\boctave\s*=\s*(-?\d+)/.exec(attrs),octave=(old?Number(old[1]):0)+1;
 // The little 8 below the clef supplies playback transposition. Raising the
 // parsed notes by one octave keeps the original sound; no MIDI shift is added.
 return attrs.replace(clef[0],'clef='+clef[1]+'-8').replace(/\boctave\s*=\s*-?\d+/g,'')+' octave='+octave;
}
// An inline MIDI transpose overrides both the clef and the voice's default
// playback transposition. Offset it by the change in written note pitch.
function projectMidiTransposes(source,visualShifts){
 if(!visualShifts.size||!source.includes('MIDI transpose'))return source;
 var firstKey=/^K:[^\n]*(?:\n|$)/m.exec(source);
 if(!firstKey)return source;
 var start=firstKey.index+firstKey[0].length,current=G.voiceOrder(source)[0];
 var body=source.slice(start).split('\n').map(function(line){
  if(/^V:/.test(line)){var voice=/^V:\s*([^\s]+)/.exec(line);if(voice)current=voice[1];return line;}
  // Skip lyrics, comments, and quoted ABC text containing literal directives.
  if(/^[A-Za-z]:/.test(line))return line;
  return line.replace(/"(?:\\.|[^"\\])*"|%.*|\[V:\s*([^\s\]]+)[^\]]*\]|(\[I:MIDI transpose\s+)([+-]?\d+)(\s*\])/g,function(token,id,prefix,value,end){
   if(id)current=id;
   if(prefix&&visualShifts.has(current))return prefix+(Number(value)-visualShifts.get(current))+end;
   return token;
  });
 });
 return source.slice(0,start)+body.join('\n');
}
function notation(ABC,source,mode){
 var names=Object.create(null);G.parse(source).units.forEach(function(unit){unit.voices.forEach(function(id){names[id]=unit.label;});});
 var bases=[['C',0],['_B',2],['_E',9],['D',-2],['E',-4],['F',-5],['G',-7],['A',-9],['B',-11],['_A',4],['_G',6],['_D',11]];
 var declared=new Set(),visualShifts=new Map();
 var result=source.replace(/^V:\s*([^\s]+)([^\n]*)/gm,function(line,id,attrs){
  if(declared.has(id)&&!attrs.trim())return line;
  declared.add(id);
  var readable=octaveReading(attrs,names[id],mode);if(readable!==null){visualShifts.set(id,12);return 'V:'+id+readable;}
  if(/\bscore\s*=/.test(attrs))return line;var trans=/\btranspose\s*=\s*(-?\d+)/.exec(attrs),base=trans?Number(trans[1]):0,shift=mode==='written'?(base?0:shiftFor(names[id])):base;
  if(!shift)return line;
  var soundTranspose=base-shift;
  if(mode==='written'&&!base&&shiftFor(names[id])){
   // Source notes written under an octave clef already include its octave.
   // Convert that display offset when moving to the instrument's ordinary clef.
   var octaveClef=/\bclef\s*=\s*(?:treble|bass)([+-]8)\b/.exec(attrs);
   if(octaveClef){shift+=octaveClef[1]==='-8'?-12:12;attrs=attrs.replace(octaveClef[0],'clef=treble');}
   else attrs=attrs.replace(/\bclef\s*=\s*bass\b/,'clef=treble');
  }
  var item=bases.find(function(pair){return Number.isInteger((shift-pair[1])/12);});if(!item)return line;
  visualShifts.set(id,shift);
  var oct=/\boctave\s*=\s*(-?\d+)/.exec(attrs),octave=(oct?Number(oct[1]):0)+(shift-item[1])/12;
  attrs=attrs.replace(/\b(?:transpose|octave)\s*=\s*-?\d+/g,'');return 'V:'+id+attrs+' score='+item[0]+(octave?' octave='+octave:'')+' transpose='+soundTranspose;
 });
 result=projectMidiTransposes(result,visualShifts);
 var clean=function(value){return JSON.stringify(value,function(key,value){return key==='startChar'||key==='endChar'?undefined:value;});};
 if(clean(ABC.parseOnly(source)[0].setUpAudio({chordsOff:true}))!==clean(ABC.parseOnly(result)[0].setUpAudio({chordsOff:true})))throw Error('Tonehøjden kunne ikke ændres sikkert for dette partitur.');return result;
}
exports.select=select;exports.notation=notation;
})();

