/*\
title: $:/plugins/huwiki/abc/sing-along.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// "Fællessang": an introduction made from the song's own last bars, every
// written verse, and a last chord people can stop on. The score is never
// changed. The extra bars only exist in the prepared sound, before and after
// the song, so cursor, projector and bar numbers keep their places.
var EPS=.0001;
var SESSION='$:/temp/huwiki/abc/SingAlong',CONFIG='$:/config/huwiki/abc/SingAlong';
var LENGTHS=[0,2,4,8];

function read(wiki,title){return wiki&&wiki.getTiddlerText?wiki.getTiddlerText(title,''):'';}
// The choice belongs to the occasion, not to one song. It lasts until the wiki
// is reloaded; the config tiddler decides how the wiki starts.
function isOn(wiki){return (read(wiki,SESSION)||read(wiki,CONFIG))==='yes';}
function setOn(wiki,value){if(wiki&&wiki.setText)wiki.setText(SESSION,'text',null,value?'yes':'no');}
function changed(changes){return !!(changes&&(changes[SESSION]||changes[CONFIG]));}

function near(a,b){return Math.abs(a-b)<EPS;}
function meterLength(event){
 var type=event&&event.type,list=event&&event.value;
 if(type==='common_time'||type==='cut_time')return 1;
 if(!Array.isArray(list)||!list.length)return 0;
 var total=list.reduce(function(sum,item){
  return sum+String(item.num||'').split('+').reduce(function(n,part){return n+(Number(part)||0);},0)/(Number(item.den)||Number(list[list.length-1].den)||4);
 },0);
 return total>0?total:0;
}
// What is heard in one written bar: attacks with their place and pitch.
function attacks(measure){
 var at=0,factor=1,out=new Set();
 measure.events.forEach(function(e){
  if(e.el_type!=='note')return;
  if(e.startTriplet)factor=Number(e.tripletMultiplier)||1;
  (e.pitches||[]).forEach(function(p){if(!p.endTie)out.add(Math.round(at*96)+':'+p.pitch);});
  at+=(Number(e.duration)||0)*factor;if(e.endTriplet)factor=1;
 });
 return out;
}
function alike(a,b){
 if(!a.size&&!b.size)return 1;
 var same=0;a.forEach(function(x){if(b.has(x))same++;});
 return same/Math.max(a.size,b.size);
}
// Find the verses in the order the song is performed: first as the same music
// coming round again, then by names written in the score, else the whole song.
function findRounds(bars,order,labels,full){
 var n=order.length,start=n>1&&bars[order[0]].duration<full-EPS?1:0,best=null;
 var marks=bars.map(function(b){return b.attacks;});
 // A shorter figure is a vamp, not a verse.
 for(var period=8;period<=Math.floor(n/2)&&!best;period++)for(var off=0;off<=start;off++){
  var count=Math.floor((n-off)/period),rest=n-off-count*period;
  if(count<2||rest>4)continue;
  var total=0,low=0,compared=(count-1)*period;
  for(var i=off+period;i<off+count*period;i++){
   var score=alike(marks[order[i]],marks[order[i-period]]);total+=score;if(score<.5)low++;
  }
  // With a sung pickup the verses can be counted from two places. Take the one
  // that fits the music and leaves least over.
  var fit=total/compared-rest*.02;
  if(total/compared>=.8&&low/compared<=.15&&(!best||fit>best.fit))best={period:period,off:off,count:count,fit:fit};
 }
 var out=[],r;
 if(best){
  for(r=0;r<best.count;r++)out.push({start:r?best.off+r*best.period:0,end:best.off+(r+1)*best.period});
  return out;
 }
 var verses=[],last=n;
 order.forEach(function(index,at){
  var label=labels[index];if(!label)return;
  if(/^(?:\d+\s*[.:]?\s*)?vers(?:e\b|\b|\s|\d)|^\d+\.?$/i.test(label))verses.push(at);
  else if(/^(?:outro|efterspil|coda|slut)/i.test(label))last=Math.min(last,at);
 });
 verses=verses.filter(function(at){return at<last;});
 if(verses.length>1){
  for(r=0;r<verses.length;r++)out.push({start:r?verses[r]:0,end:r+1<verses.length?verses[r+1]:last});
  return out;
 }
 return [{start:0,end:n}];
}
function chordRoot(name){
 var m=/^\(?([A-G])([#b♯♭]?)([^/]*)/.exec(String(name||'').trim());if(!m)return null;
 var pc={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1]]+(/[#♯]/.test(m[2])?1:/[b♭]/.test(m[2])?-1:0);
 return {pc:(pc+12)%12,minor:/^(?:m(?!aj)|min|-|dim|°|ø)/.test(m[3])};
}
// An open last chord asks for the tonic. A relative key, or a song that has
// moved to a new key, has already come home and is left as it is.
function isOpen(chord,tonic){
 if(!chord||!tonic)return false;
 var step=(chord.pc-tonic.pc+12)%12,minorKey=tonic.third===3;
 if(step===5||step===7)return true;
 if(step===10)return !chord.minor;
 if(step===2)return chord.minor;
 if(step===4)return !minorKey&&chord.minor;
 if(step===11)return !minorKey;
 if(step===8)return minorKey;
 return false;
}
// One description of the song, in performed bars and whole notes.
function analyse(ABC,source,plan,fields){
 source=String(source||'').replace(/\r\n?/g,'\n');
 if(!plan||!plan.order||!plan.order.length)return null;
 var Plans=require('$:/plugins/huwiki/abc/repeat-plan.js'),Charts=require('$:/plugins/huwiki/abc/chord-chart.js');
 var tune=ABC.parseOnly(source)[0];if(!tune)return null;
 var collected=Plans.collect(tune),voice=collected.voices[collected.selected];if(!voice)return null;
 var fraction=tune.getMeterFraction(),plain=fraction.num/fraction.den;
 var bars=voice.measures.map(function(m){return {start:m.start,duration:m.duration,full:meterLength(m.header.meter)||plain,attacks:attacks(m),rest:!m.events.some(function(e){return e.pitches&&e.pitches.length;})};});
 if(plan.order.some(function(i){return !bars[i];}))return null;
 var labels=[],intro=false;
 collected.voices.forEach(function(v){v.annotations.forEach(function(a){
  var name=String(a.name||'').trim();
  if(a.part&&name&&!labels[a.bar])labels[a.bar]=name;
  if(a.bar<2&&/^(?:intro|forspil|indledning|optakt\s*\d)/i.test(name))intro=true;
 });});
 var order=plan.order,times=[0];order.forEach(function(i){times.push(times[times.length-1]+bars[i].duration);});
 // Whole bars of rest before the first sung note are an introduction too.
 if(order.length>4&&bars[order[0]].rest&&bars[order[1]].rest)intro=true;
 var first=bars[order[0]],pickup=first.duration<first.full-EPS?first.duration:0;
 var finalBar=order[order.length-1],end=bars[finalBar].start+bars[finalBar].duration,name='';
 (Charts.extract(ABC,source).chords||[]).forEach(function(c){if(c.time<end-EPS)name=c.name;});
 var tonic=require('$:/plugins/huwiki/abc/accompaniment.js').finalTonic(tune,plan),shift=Number(fields&&fields['abc-playback-transpose'])||0;
 // The written key and the written chord are compared before any transposition.
 var midi=Number(tune.formatting&&tune.formatting.midi&&tune.formatting.midi.transpose&&tune.formatting.midi.transpose[0])||0;
 var written=tonic&&{pc:((tonic.pc-midi)%12+12)%12,third:tonic.third},silent=/^(?:N\.?\s*C\.?|no\s*chord|tacet|break)$/i.test(name);
 // Where a verse is taken up again: on its first beat, or on its pickup when
 // the bar before has room for it.
 function comeBack(r){
  var opening=bars[order[r.start]],last=bars[order[r.end-1]],beat=times[r.start]+(opening.duration<opening.full-EPS&&r.end-r.start>1?opening.duration:0);
  var left=last.full-last.duration;
  return pickup&&left>EPS&&left<=pickup+EPS?Math.max(0,beat-left):beat;
 }
 return {order:order,bars:bars,times:times,total:times[times.length-1],pickup:pickup,hasIntro:intro,lastChord:name,voices:collected.voices.length,melody:collected.selected,
  rounds:findRounds(bars,order,labels,first.full).map(function(r){return {startBar:r.start,endBar:r.end,start:times[r.start],end:times[r.end],again:comeBack(r)};}),
  tonic:tonic&&{pc:((tonic.pc+shift)%12+12)%12,third:tonic.third,fifth:tonic.fifth},
  open:!silent&&isOpen(chordRoot(name),written)};
}
// The last bars that lead back to the beginning. A song with several verses
// uses the end of the first one, where the players are still moving on.
function introWindow(song,count){
 if(!song||!(count>0)||song.hasIntro)return null;
 var round=song.rounds[0],to=round.endBar,from;
 function sung(at){return song.bars[song.order[at]].attacks.size>0;}
 // Without any tune nobody finds the first note: pass over an ending where only
 // the band plays.
 for(var end=to;end-round.startBar>=Math.min(count,round.endBar-round.startBar);end--){
  var heard=0;for(var i=Math.max(round.startBar,end-count);i<end;i++)if(sung(i))heard++;
  if(heard*2>=Math.min(count,end-round.startBar)&&(sung(end-1)||end<2||sung(end-2))){to=end;break;}
 }
 from=Math.max(round.startBar,to-count);
 if(from===0&&song.pickup&&to-from>1)from=1;
 var last=song.bars[song.order[to-1]],first=song.bars[song.order[0]];
 // The sung pickup belongs in the last bar of the introduction.
 var lastLength=Math.max(0,Math.max(last.full,last.duration)-(song.pickup?first.duration:0));
 if(from===to-1&&lastLength<EPS)return null;
 var start=song.times[from],before=song.times[to-1]-start;
 return {start:start,end:Math.min(song.times[to],song.times[to-1]+lastLength),length:before+lastLength,bars:to-from};
}
function isMelody(track){return track.huwabcVoice!==undefined||track.huwabcPart===undefined||/^score:/.test(track.huwabcPart);}
function programOf(track){var p=track.find(function(e){return e.cmd==='program';});return p&&Number(p.instrument)||0;}
function copyTrack(track,events){Object.keys(track).forEach(function(key){if(!/^\d+$/.test(key))events[key]=track[key];});return events;}
function register(pc,low,high,target){
 var best=null;for(var p=low;p<=high;p++)if(p%12===pc&&(best===null||Math.abs(p-target)<Math.abs(best-target)))best=p;return best;
}
function closing(track,at,length,tonic){
 var notes=track.filter(function(e){return e.cmd==='note'&&e.volume>0&&e.duration>0;});
 if(!notes.length)return [];
 var last=notes.reduce(function(a,b){return b.start>a.start?b:a;}),pitches;
 if(track.huwabcPart==='drumVolume')pitches=[Math.min.apply(null,notes.slice(-8).map(function(n){return n.pitch;}))];
 else if(track.huwabcPart==='bassVolume')pitches=[register(tonic.pc,33,50,last.pitch)];
 else if(track.huwabcPart==='chordVolume'){var root=register(tonic.pc,48,59,54);pitches=[root,root+tonic.third,root+tonic.fifth];}
 else return [];
 var program=last.instrument===undefined?programOf(track):last.instrument;
 return pitches.map(function(p){return {cmd:'note',pitch:p,start:at,duration:length,gap:0,volume:last.volume,instrument:program,huwabcEnding:true};});
}
// Put the introduction before, and the closing chord after, one prepared
// sequence. All numbers are whole notes.
function extend(sequence,song,options){
 options=options||{};
 if(!song||!sequence||!Array.isArray(sequence.tracks)||Math.abs(sequence.totalDuration-song.total)>.01)return null;
 var window=introWindow(song,options.bars),lead=window?window.length:0,total=sequence.totalDuration;
 var finalBar=song.bars[song.order[song.order.length-1]],full=finalBar.full;
 // The closing chord falls on the next downbeat, also after a short last bar.
 var gap=song.pickup&&finalBar.duration<full-EPS?full-finalBar.duration:0;
 var backed=song.tonic&&sequence.tracks.some(function(t){return /^(?:bass|chord)Volume$/.test(t.huwabcPart||'')&&t.some(function(e){return e.cmd==='note';});});
 var follows=!!(backed&&song.open&&options.tonic!==false),room=backed?full:0;
 // Otherwise it waits out of the way and is only used when somebody stops the
 // song after an earlier verse.
 var tailAt=total+(follows?gap:2*full);
 if(!lead&&!room)return null;
 var tracks=sequence.tracks.map(function(track){
  var head=[],body=[],program=0,intro=[],melody=isMelody(track);
  track.forEach(function(e){
   if(e.cmd==='program')program=Number(e.instrument)||0;
   if(e.cmd!=='note'){
    var moved=Object.assign({},e);if(Number.isFinite(e.start)&&e.start>0)moved.start=e.start+lead;
    (body.length?body:head).push(moved);return;
   }
   var held=follows&&!melody&&gap&&near(e.start+e.duration,total)?gap:0;
   body.push(Object.assign({},e,{start:e.start+lead,duration:e.duration+held}));
   if(!window||!(e.volume>0)||e.huwabcEnding)return;
   var from=Math.max(e.start,window.start),to=Math.min(e.start+e.duration,window.end);
   if(to-from<EPS||e.start>=window.end-EPS||melody&&e.start<window.start-EPS||track.huwabcPart==='drumVolume'&&e.start<window.start-EPS)return;
   var copy=Object.assign({},e,{start:from-window.start,duration:to-from,instrument:e.instrument===undefined?program:e.instrument});
   delete copy.startChar;delete copy.endChar;delete copy.huwabcGlideSource;delete copy.huwabcGlideTarget;
   intro.push(copy);
  });
  return copyTrack(track,head.concat(intro,body,room?closing(track,lead+tailAt,room,song.tonic):[]));
 });
 var out=Object.assign({},sequence,{tracks:tracks,totalDuration:lead+(room?tailAt+room:total)});
 if(sequence.huwabcExpression){
  out.huwabcExpression={};
  Object.keys(sequence.huwabcExpression).forEach(function(key){out.huwabcExpression[key]=sequence.huwabcExpression[key].map(function(p){
   var q=Object.assign({},p,{time:p.time+lead});if(p.anchor!==undefined)q.anchor=p.anchor+lead;return q;
  });});
 }
 return {sequence:out,lead:lead,song:total,tail:room,tailAt:tailAt,follows:follows,bars:window?window.bars:0};
}
exports.LENGTHS=LENGTHS;exports.isOn=isOn;exports.setOn=setOn;exports.changed=changed;
exports.analyse=analyse;exports.findRounds=findRounds;exports.introWindow=introWindow;exports.extend=extend;exports.isOpen=isOpen;exports.chordRoot=chordRoot;
})();
