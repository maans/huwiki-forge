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
function legacyNotation(ABC,source,mode,skip){
 var names=Object.create(null);G.parse(source).units.forEach(function(unit){unit.voices.forEach(function(id){names[id]=unit.label;});});
 var bases=[['C',0],['_B',2],['_E',9],['D',-2],['E',-4],['F',-5],['G',-7],['A',-9],['B',-11],['_A',4],['_G',6],['_D',11]];
 var declared=new Set(),visualShifts=new Map();
 var result=source.replace(/^V:\s*([^\s]+)([^\n]*)/gm,function(line,id,attrs){
  if(skip&&skip.has(id))return line;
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

function fields(source){
 var match=/^K:([^\n]*)(?:\n|$)/m.exec(source);
 if(!match)throw Error('ABC-kilden mangler K:.');
 return {header:source.slice(0,match.index),key:match[1],body:source.slice(match.index+match[0].length)};
}
function changeFields(source,change){
 return source.split('\n').map(function(line){
  if(/^[VK]:/.test(line))return change(line);
  return line.replace(/"(?:\\.|[^"\\])*"|%.*|\[[VK]:[^\]]*\]/g,function(token){return token[0]==='['?change(token):token;});
 }).join('\n');
}
function removeViewAttributes(field,plainClef){
 return field.replace(/"(?:\\.|[^"\\])*"|\b(?:score|octave|transpose)\s*=\s*[^\s\]]+|\b(?:treble|bass|alto|tenor)(?:[-+_^](?:8|16))\b/g,function(token){
  if(token[0]==='"')return token;
  if(/^(?:score|octave|transpose)\b/.test(token))return '';
  return plainClef?token.replace(/[-+_^](?:8|16)$/,''):token;
 });
}
function writtenSource(source){
 var blank=function(token){return ' '.repeat(token.length);};
 source=changeFields(source,function(field){return field.replace(/"(?:\\.|[^"\\])*"|\btranspose\s*=\s*[^\s\]]+|\b(?:treble|bass|alto|tenor)([-+_^](?:8|16))\b/g,function(token,octave){
  if(token[0]==='"')return token;
  return octave?token.slice(0,-octave.length)+blank(octave):blank(token);
 });});
 return source.replace(/^%%MIDI transpose[^\n]*/gm,function(token){return '%'+blank(token.slice(1));}).replace(/"(?:\\.|[^"\\])*"|%[^\n]*|\[I:MIDI transpose\s+[+-]?\d+\s*\]/g,function(token){return token.startsWith('[I:')?blank(token):token;});
}
function writtenNotes(ABC,source){
 var tune=ABC.parseOnly(writtenSource(source))[0],notes=[],bar=0;tune.setUpAudio({chordsOff:true});
 tune.lines.forEach(function(line){(line.staff||[]).forEach(function(staff){staff.voices.forEach(function(voice){voice.forEach(function(event){
  if(event.el_type==='bar')bar++;
  if(event.el_type==='note')notes.push({event:event,bar:bar});
 });});});});
 return notes;
}
function repairAccidentals(ABC,original,source,delta){
 // The vendor sometimes omits a natural after changing enharmonic spelling,
 // allowing an earlier accidental in the same bar to leak into that note.
 // Restore only the affected pitch for the rest of that bar, using the
 // original parsed pitches as the reference. Source annotations stay intact.
 var before=writtenNotes(ABC,original),after=writtenNotes(ABC,source),affected=new Map();
 if(before.length!==after.length)return source;
 after.forEach(function(row,i){(row.event.pitches||[]).forEach(function(pitch,j){
  var a=before[i].event.midiPitches&&before[i].event.midiPitches[j],b=row.event.midiPitches&&row.event.midiPitches[j];
  if(a&&b&&a.pitch+delta!==b.pitch){var key=row.bar+':'+pitch.pitch;if(!affected.has(key))affected.set(key,i);}
 });});
 var edits=[];
 after.forEach(function(row,i){
  var event=row.event,replace=Object.create(null);
  (event.pitches||[]).forEach(function(pitch,j){
   var first=affected.get(row.bar+':'+pitch.pitch),sound=before[i].event.midiPitches&&before[i].event.midiPitches[j];
   if(first===undefined||i<first||!sound)return;
   var natural=60+12*Math.floor(pitch.pitch/7)+[0,2,4,5,7,9,11][((pitch.pitch%7)+7)%7],accidental=sound.pitch+delta-natural;
   if(Number.isInteger(accidental)&&accidental>=-2&&accidental<=2)replace[j]=['__','_','=','^','^^'][accidental+2];
  });
  if(!Object.keys(replace).length)return;
  var at=0,part=source.slice(event.startChar,event.endChar);
  part=part.replace(/"(?:\\.|[^"\\])*"|![^!]*!|\+[^+]*\+|\{[^}]*\}|\[[A-Za-z]:[^\]]*\]|([=_^]*)([A-Ga-g][,']*)/g,function(token,accidental,name){
   if(name===undefined)return token;
   var index=at++,pitch=event.pitches[index];
   return replace[index]&&pitch&&pitch.name.replace(/^[=_^]+/,'')===name?replace[index]+name:token;
  });
  edits.push({start:event.startChar,end:event.endChar,text:part});
 });
 edits.sort(function(a,b){return b.start-a.start;}).forEach(function(edit){source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);});
 return source;
}
function partView(ABC,raw,id,view){
 var tune=ABC.parseOnly(raw)[0],staff=tune.lines.find(function(line){return line.staff&&line.staff.length;});
 if(!staff)return raw;
 if(/^perc/.test(staff.staff[0].clef&&staff.staff[0].clef.type||'')||tune.setUpAudio({chordsOff:true}).tracks.some(function(track){return track.some(function(event){return event.cmd==='program'&&event.instrument===128;});}))return raw;
 var first=Infinity;
 tune.lines.forEach(function(line){(line.staff||[]).forEach(function(staff){staff.voices.forEach(function(voice){voice.forEach(function(event){if(event.el_type==='note'&&Number.isInteger(event.startChar))first=Math.min(first,event.startChar);});});});});
 var prefix=raw.slice(0,first),octave=0,score=0;
 changeFields(prefix,function(field){
  field.replace(/"(?:\\.|[^"\\])*"|\b(octave|score)\s*=\s*([^\s\]]+)/g,function(token,key,value){
   if(key==='octave')octave=Number(value)||0;
   if(key==='score')score={_B:2,_E:9,_b:-10,_e:-3}[value]||0;
  });return field;
 });
 var clef=staff.staff[0].clef||{},octaveClef=/[-+_^](8|16)$/.exec(clef.type||''),sound=octaveClef?( /[-_]/.test(octaveClef[0])?-1:1)*(octaveClef[1]==='16'?24:12):(clef.transpose||0);
 var profiles=require('$:/plugins/huwiki/abc/instrument-view.js').profiles;
 var sourceMode=!view.id||view.id==='source',profile=profiles[view.id];
 if(!sourceMode&&!profile)throw Error('Ukendt instrumentvisning: '+view.id);
 var capo=view.capo===undefined||view.capo===null?0:Number(view.capo),extra=view.transpose===undefined?0:Number(view.transpose);
 if(!Number.isInteger(capo)||capo<0||capo>8||!Number.isInteger(extra)||extra< -11||extra>11)throw Error('Capo skal være 0–8 og transponering −11–11.');
 var desired=(sourceMode?0:profile.semitones)+extra-capo,rendered=score+12*octave,shift=rendered+(sourceMode?0:sound)+desired;
 if(sourceMode&&!desired)return raw;
 var delta=shift-rendered,compensation=sound-delta;
 var clean=changeFields(raw,function(field){
  field=removeViewAttributes(field,true);
  return !sourceMode&&profile.semitones?field.replace(/\bclef\s*=\s*(?:bass|alto|tenor)(?![\w+-])/g,'clef=treble'):field;
 });
 // The vendor's V:score accepts only Bb/Eb families. Actual transposition is
 // needed for arbitrary capo positions and keys, including chord symbols.
 // Keep the text transposer within one octave; larger shifts in the vendor
 // can lose an octave at the edges of its spelling tables.
 var chromatic=((shift+6)%12+12)%12-6,octaves=(shift-chromatic)/12;
 var transposed=require('$:/plugins/huwiki/abc/transpose.js').apply(ABC,clean,chromatic);
 transposed=projectMidiTransposes(transposed,new Map([[id,delta]]));
 transposed=transposed.replace(/^%%MIDI transpose\s+([+-]?\d+)(.*)$/gm,function(line,value,tail){return '%%MIDI transpose '+(Number(value)-delta)+tail;});
 // The voice transpose compensates for its rewritten notes. Octave clefs
 // otherwise override this value in ABCJS, so configured voices use the
 // ordinary clef with the equivalent sounding offset made explicit.
 var part=fields(transposed),declared=false;
 var attributes=(octaves?' octave='+octaves:'')+' transpose='+compensation;
 part.header=part.header.replace(/^V:[^\n]*/gm,function(line){declared=true;return line+attributes;});
 if(!declared)part.header+='V:'+id+attributes+'\n';
 return repairAccidentals(ABC,raw,part.header+'K:'+part.key+'\n'+part.body,delta);
}
function percussionMaps(ABC,source){
 // ABCJS's MIDI sequencer can inherit the preceding pitched staff's key for
 // an unmapped percussion note. Explicit mappings preserve its original
 // drum number without changing its written symbol or any pitched voice.
 var tune=ABC.parseOnly(source)[0],mapped=new Set(),notes=new Map(),conflicts=new Set();
 source.replace(/^%%percmap\s+(\S+)/gm,function(line,name){mapped.add(name);});
 tune.setUpAudio({chordsOff:true});
 tune.lines.forEach(function(line){(line.staff||[]).forEach(function(staff){
  if(!/^perc/.test(staff.clef&&staff.clef.type||''))return;
  staff.voices.forEach(function(voice){voice.forEach(function(event){(event.pitches||[]).forEach(function(pitch,index){
   var sound=event.midiPitches&&event.midiPitches[index],name=pitch.name;
   if(!name||mapped.has(name)||!Number.isFinite(sound&&sound.pitch))return;
   if(notes.has(name)&&notes.get(name)!==sound.pitch)conflicts.add(name);
   notes.set(name,sound.pitch);
  });});});
 });});
 return Array.from(notes).filter(function(pair){return !conflicts.has(pair[0]);}).map(function(pair){return '%%percmap '+pair[0]+' '+pair[1]+' normal\n';}).join('');
}
function notation(ABC,source,mode,views){
 var ids=G.voiceOrder(source),implicit=!ids.length,requested=Object.keys(views||{});
 if(!requested.length)return legacyNotation(ABC,source,mode);
 if(implicit){
  var single=views.__single||views.default||views['1'];
  if(!single)return legacyNotation(ABC,source,mode);
  views={__single:single};ids=['__single'];source=source.replace(/^K:/m,'V:__single\nK:');
 }
 var configured=ids.filter(function(id){return views[id]&&typeof views[id]==='object';});
 if(!configured.length)return legacyNotation(ABC,source,mode);
 source=source.replace(/\r\n?/g,'\n');
 var original=source,absolute=new Set(configured.filter(function(id){return views[id].id&&views[id].id!=='source';}));
 var baseline=legacyNotation(ABC,source,mode,absolute),base=fields(baseline),headers=[],bodies=[];
 ids.forEach(function(id){
  var raw=select(absolute.has(id)?original:baseline,[id]);
  if(configured.includes(id))raw=partView(ABC,raw,id,views[id]);
  var part=fields(raw);headers.push((part.header.match(/^V:[^\n]*(?:\n|$)/gm)||[]).join(''));
  bodies.push('V:'+id+'\nK:'+part.key+'\n'+part.body.trim());
 });
 var result=base.header.replace(/^V:[^\n]*(?:\n|$)/gm,'')+headers.join('')+'K:'+base.key+'\n'+bodies.join('\n');
 var clean=function(value){return JSON.stringify(value,function(key,value){return key==='startChar'||key==='endChar'?undefined:value;});};
 var before=clean(ABC.parseOnly(original)[0].setUpAudio({chordsOff:true}));
 if(before!==clean(ABC.parseOnly(result)[0].setUpAudio({chordsOff:true}))){
  var maps=percussionMaps(ABC,original);if(maps)result=result.replace(/^K:/m,maps+'K:');
  if(before!==clean(ABC.parseOnly(result)[0].setUpAudio({chordsOff:true})))throw Error('Instrumentvisningen kunne ikke ændres uden at ændre lyden.');
 }
 return result;
}
exports.select=select;exports.notation=notation;
})();
