/*\
title: $:/plugins/huwiki/leadsheet/lead.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// From what the network heard to a lead sheet: a melody, a bass line, bars and
// chord symbols. Pure functions: no DOM, network or wiki, and no language model.
// The numbers in SETS, C and M were found by trying them on 21 small tunes that
// were played with recorded piano, guitar, accordion and strings.
var LOW=21;
var P=null;exports.SETS={"melody":{"on":0.443,"off":0.168,"hold":0.285,"short":0.091,"over":0.399,"overOn":0.086,"again":0.898,"height":0,"jump":0.058,"level":0.977,"first":1.286,"under":0.054,"none":0.309,"keep":0,"cost":-0.006,"reg":0.082,"held":0.199,"mid":68.054},"bass":{"on":0.599,"off":0.173,"hold":0.472,"short":0.091,"over":0.473,"overOn":0.155,"again":0.865,"height":0.128,"jump":0.042,"level":1.01,"first":0.56,"under":1.033,"none":0.7,"keep":0.022,"cost":-0.023,"reg":0.043,"held":0.074,"mid":45.973}};
exports.P=exports.SETS.melody;
// Notes from the network's rows: a clear beginning, and as long as it sounds.
exports.notes=function(rows,set){
 if(set)P=set;
 var N=rows.note,O=rows.onset,step=rows.step,n=N.length,out=[];
 for(var k=0;k<88;k++){
  var last=null;
  for(var t=1;t<n-1;t++){
   var o=O[t][k];if(o<P.on||o<O[t-1][k]||o<=O[t+1][k])continue;
   var peak=0;for(var i=t;i<Math.min(n,t+8);i++)peak=Math.max(peak,N[i][k]);if(peak<P.hold)continue;
   var e=t+2,gap=0;while(e<n&&gap<6){gap=N[e][k]<P.off?gap+1:0;e++;}e-=gap;
   if((e-t)*step<P.short)continue;
   if(last&&t-last.t<5)continue;
   var sum=0,c=0;for(i=t+1;i<Math.min(e,t+30);i++){sum+=N[i][k];c++;}
   // A bowed or blown note trembles. That is not a new one.
   var dip=1;for(i=Math.max(0,t-6);i<=t;i++)dip=Math.min(dip,N[i][k]);if(last&&last.e>=t-2&&o<P.again&&dip>P.off){last.e=Math.max(last.e,e);continue;}
   if(last&&last.e>t)last.e=t;
   last={t:t,e:e,pitch:k+LOW,on:o,level:c?sum/c:0};out.push(last);
  }
 }
 return out.map(function(x){return {pitch:x.pitch,start:x.t*step,end:x.e*step,on:x.on,level:x.level};}).sort(function(a,b){return a.start-b.start||a.pitch-b.pitch;});
};
var OVER=[12,19,24,28,31,34,36];
// How much each note looks like an overtone of one that begins with it below.
exports.weigh=function(notes,set){
 if(set)P=set;
 notes.forEach(function(x,i){
  x.over=0;for(var j=i-1;j>=0&&notes[j].start>x.start-.05;j--)look(notes[j]);for(j=i+1;j<notes.length&&notes[j].start<x.start+.05;j++)look(notes[j]);
  function look(y){if(OVER.indexOf(x.pitch-y.pitch)<0)return;var o=Math.max(0,Math.min(1,(y.level*P.over+P.overOn-x.level)/.3+.0))+(y.on>x.on?0:-.3);x.over=Math.max(x.over,o);}
 });
 return notes;
};
// One line through the notes: the melody (up=1) or the bass (up=-1).
exports.line=function(notes,up,set){
 if(set)P=set;
 var slices=[];notes.forEach(function(x){var s=slices[slices.length-1];if(s&&x.start-s.t<.045)s.all.push(x);else slices.push({t:x.start,all:[x]});});
 var paths=[{score:0,last:null,back:null,ref:P.mid}];
 slices.forEach(function(s){
  var next=new Map();
  function offer(key,p){var q=next.get(key);if(!q||q.score<p.score)next.set(key,p);}
  paths.forEach(function(p){
   var held=p.last&&p.last.end>s.t+.05;
   // Nobody begins: fine when the line is still sounding, and dearer when something clear stands above it.
   var best=0;s.all.forEach(function(x){if(!held||(x.pitch-p.last.pitch)*up>0)best=Math.max(best,(x.on-.3)*(1-x.over));});
   offer(p.last,{score:p.score+(held?P.held:0)-P.none*best,last:p.last,back:p.back,ref:p.ref});
   s.all.forEach(function(x){
    if(up<0&&x.pitch>64||up>0&&x.pitch<50)return;
    var g=P.first*(x.on-.45)+P.level*(x.level-.3)-x.over+P.height*up*(x.pitch-p.ref)/2-P.cost;if((x.pitch-P.mid)*up<0)g+=P.reg*(x.pitch-P.mid)*up;
    s.all.forEach(function(y){if((y.pitch-x.pitch)*up>0)g-=P.under*Math.max(0,y.on-.35)*(1-Math.min(1,y.over));});
    if(p.last){g-=P.jump*Math.max(0,Math.abs(x.pitch-p.last.pitch)-(up>0?4:7));if(held&&(p.last.pitch-x.pitch)*up>0)g-=P.keep*p.last.level*2;}
    offer(x,{score:p.score+g,last:x,back:{note:x,back:p.back},ref:p.ref*.9+x.pitch*.1});
   });
  });
  paths=Array.from(next.values()).sort(function(a,b){return b.score-a.score;}).slice(0,24);
 });
 var out=[],b=paths[0].back;while(b){out.push(Object.assign({},b.note));b=b.back;}out.reverse();
 for(var i=0;i+1<out.length;i++)if(out[i].end>out[i+1].start)out[i].end=out[i+1].start;
 return out;
};
})();
(function(){
"use strict";
// ---- chords ----
var TYPES=exports.TYPES=[["",[0,4,7]],["m",[0,3,7]],["7",[0,4,7,10]],["maj7",[0,4,7,11]],["m7",[0,3,7,10]],["dim",[0,3,6]],["m7b5",[0,3,6,10]],["sus4",[0,5,7]],["aug",[0,4,8]]];
var C=exports.C={"miss":0.814,"extra":0.357,"rich":0.152,"rare":0.32,"scale":0.107,"bass":0.272,"change":0.07,"over":0.229,"floor":0.039,"third":0.969,"mel":0.2};
// How much of each of the twelve notes sounds between two moments.
exports.sound=function(notes,from,to,melody){
 var v=new Float64Array(12),low=null;
 notes.forEach(function(n){
  var a=Math.max(from-.04,n.start),b=Math.min(to-.04,n.end);if(b-a<.03)return;
  var w=n.level*(1-C.over*Math.max(0,Math.min(1,n.over||0)))*Math.sqrt(Math.min(1,(b-a)/(to-from)));
  if(melody&&melody.some(function(m){return m.pitch===n.pitch&&Math.abs(m.start-n.start)<.03;}))w*=C.mel;
  v[n.pitch%12]+=w;
 });
 return v;
};
// notes, the bass line, the spans [[from,to]…], the notes of the key as 12 flags
exports.chords=function(notes,bass,spans,scale,melody){
 return spans.map(function(s){
  var v=exports.sound(notes,s[0],s[1],melody),sum=0,i;for(i=0;i<12;i++)sum+=v[i];if(sum<.25)return null;for(i=0;i<12;i++)v[i]/=sum;
  // The bass note that begins the span, or the one that sounds the longest.
  var low=null,best=0;bass.forEach(function(b){var d=Math.min(s[1],b.end)-Math.max(s[0],b.start),head=Math.abs(b.start-s[0])<.09?1:0;d=d/(s[1]-s[0])+head;if(d>best&&d>.2){best=d;low=b.pitch;}});
  var list=[];
  for(var r=0;r<12;r++)TYPES.forEach(function(t,k){
   var has=0,miss=0;t[1].forEach(function(x,j){var y=v[(r+x)%12];has+=y;miss+=Math.max(0,C.floor*2-y)/(C.floor*2)*(j===1?1+C.third:1);});
   var score=has-C.extra*(1-has)-C.miss*miss*.3-(t[1].length>3?C.rich:0)-(k>4?C.rare:0);
   // A rare chord must really be heard, not only fail to be another.
   if(k>4&&t[1].some(function(x){return v[(r+x)%12]<.1;}))score-=1;
   if(low!==null){if(low%12===r)score+=C.bass;else if(t[1].indexOf((low-r+144)%12)>=0)score+=C.bass*.3;}
   if(scale)t[1].forEach(function(x){if(!scale[(r+x)%12])score-=C.scale*.5;});
   list.push({root:r,type:t[0],score:score,bass:low});
  });
  list.sort(function(a,b){return b.score-a.score;});return list[0];
 });
};
// One chord in a bar, or two when the halves clearly say different things.
exports.harmony=function(notes,bass,bars,scale,melody){
 return bars.map(function(b){
  var whole=exports.chords(notes,bass,[[b.from,b.to]],scale,melody)[0],out=[{at:0,chord:whole}];if(!b.middle)return out;
  var h=exports.chords(notes,bass,[[b.from,b.middle],[b.middle,b.to]],scale,melody);
  if(h[0]&&h[1]&&(h[0].root!==h[1].root)&&(!whole||(h[0].score+h[1].score)/2>whole.score+C.change))out=[{at:0,chord:h[0]},{at:.5,chord:h[1]}];
  return out;
 });
};
})();
(function(){
"use strict";
var M=exports.M={bass:1,novel:2,low:.5,count:.15,three:0,long:.6,start:.6};
// Where the bars begin, from what players listen for: the bass comes, and the
// harmony changes. beats: times of the beats. Returns {every, first, sure}.
exports.downbeat=function(notes,bass,beats,choices){
 var n=beats.length,v=[],f=[],k,i;if(n<6)return null;
 var end=function(k){return k+1<n?beats[k+1]:beats[k]+(beats[k]-beats[k-1]);};
 for(k=0;k<n;k++){var s=exports.sound(notes,beats[k],end(k)),len=0;for(i=0;i<12;i++)len+=s[i]*s[i];len=Math.sqrt(len)||1;for(i=0;i<12;i++)s[i]/=len;v.push(s);}
 function cos(a,b){var c=0;for(var i=0;i<12;i++)c+=a[i]*b[i];return c;}
 function sum(a,b){var o=new Float64Array(12),l=0;for(var i=0;i<12;i++){o[i]=a[i]+(b?b[i]:0);l+=o[i]*o[i];}l=Math.sqrt(l)||1;for(i=0;i<12;i++)o[i]/=l;return o;}
 for(k=0;k<n;k++){
  var novel=k?1-cos(sum(v[k-1],v[k-2]),sum(v[k],v[k+1])):.5,b=null,hits=0;
  bass.forEach(function(x){if(Math.abs(x.start-beats[k])<.09)b=x;});notes.forEach(function(x){if(!(x.over>.5)&&Math.abs(x.start-beats[k])<.06)hits+=x.on;});
  f.push(M.novel*novel+(b?M.bass*b.on+M.low*Math.max(0,Math.min(1,(55-b.pitch)/20))+M.long*Math.min(1,(b.end-b.start)/(end(k)-beats[k])/3):0)+M.count*Math.min(4,hits));
 }
 // The bass enters on a first beat. What comes before it is an upbeat.
 var enter=-1;for(k=0;k<n&&enter<0;k++)if(bass.some(function(x){return Math.abs(x.start-beats[k])<.09;}))enter=k;
 var list=[];
 (choices||[4,3]).forEach(function(m){for(var p=0;p<m;p++){
  var a=0,c=0,d=0,e=0;for(var k=0;k<n;k++)if((k-p)%m===0&&k>=p){a+=f[k];c++;}else{d+=f[k];e++;}
  if(c>1)list.push({every:m,first:p,score:(a/c-d/e)*Math.sqrt(c/(c+1))+(m===3?M.three:0)+(enter>=0&&enter%m===p?M.start:0)});
 }});
 list.sort(function(a,b){return b.score-a.score;});return {every:list[0].every,first:list[0].first,sure:list[0].score-list[1].score};
};
})();

(function(){
"use strict";
// ---- the finished sheet ----
var KINDS=exports.KINDS=["lead","bass","both"];
exports.shape=shape;
function shape(line){return line.map(function(x){return {struck:true,pitch:x.pitch,from:x.start,to:x.end,level:x.level,clear:1};});}
// Everything the network heard, once for each recording.
exports.hear=function(rows,offset){
 // A click long before or after the music is not part of it.
 function near(list){return list.filter(function(x,i){return !(i<2||i>list.length-3)||list.some(function(y){return y!==x&&Math.abs(y.start-x.start)<2.5;});});}
 var S=exports.SETS,all=near(exports.weigh(exports.notes(rows,S.melody),S.melody)),melody=exports.line(all,1,S.melody),bass=exports.line(near(exports.weigh(exports.notes(rows,S.bass),S.bass)),-1,S.bass),d=offset||0;
 if(d)[all,melody,bass].forEach(function(l){l.forEach(function(x){if(x.moved)return;x.moved=true;x.start+=d;x.end+=d;});});
 return {all:all,melody:melody,bass:bass,seconds:rows.note.length*rows.step+d};
};
// The chord's name as it is written above the notes. A bass note is spelled from
// the chord: A7/C#, F7/Eb.
var SHARPS=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"],FLATS=["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"],MIXED=["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"];
exports.names=function(key){return /^(F|Bb|Eb|Ab|Db|Gb|Gm|Cm|Fm|Bbm|Ebm)$/.test(key)?FLATS:/^(C|G|Am|Em|Dm)$/.test(key)?MIXED:SHARPS;};
var LETTERS="CDEFGAB",PLACES=[0,2,4,5,7,9,11],STEPS=[0,1,1,2,2,3,4,4,5,5,6,6];
exports.name=function(chord,names){
 var root=names[chord.root],t=exports.TYPES.find(function(t){return t[0]===chord.type;})[1],text=root+chord.type;
 var low=chord.bass===null||chord.bass===undefined?chord.root:chord.bass%12,up=(low-chord.root+12)%12;
 if(!up||t.indexOf(up)<0)return text;
 var letter=(LETTERS.indexOf(root[0])+(up===6?4:STEPS[up]))%7,off=(low-PLACES[letter]+18)%12-6;
 return text+"/"+(Math.abs(off)<2?LETTERS[letter]+(off>0?"#":off<0?"b":""):names[low]);
};
function key(list,Transcribe){return Transcribe.keyText(Transcribe.key(shape(list.filter(function(x){return x.over<.4;}))));}
// One voice alone has no chords to hear, and a guess would only look like one.
function lonely(all){
 // How much of the time do at least three different notes sound?
 var clear=all.filter(function(x){return x.over<.4&&x.on>.55;}),many=0,some=0;if(!clear.length)return true;
 for(var t=clear[0].start,end=clear[clear.length-1].end;t<end;t+=.05){var set={};clear.forEach(function(x){if(x.start<=t&&x.end>t)set[x.pitch%12]=1;});var n=Object.keys(set).length;if(n)some++;if(n>2)many++;}
 return many/some<.15;
}
exports.lonely=lonely;
// heard: from exports.hear. options: those of Transcribe.write, and
// what: "lead" (melody), "bass" or "both". Gives what Transcribe.write gives.
exports.write=function(heard,options,Transcribe){
 var o=Object.assign({},options),what=KINDS.indexOf(o.what)<0?"lead":o.what,inside=function(l){return l.filter(function(x){return (o.from===undefined||x.start>o.from-.06)&&(o.to===undefined||x.start<o.to);});};
 var all=inside(heard.all),melody=inside(heard.melody),bass=inside(heard.bass),main=what==="bass"?bass:melody;if(!main.length||!all.length)throw Error("no-notes");
 var given=!!o.key;if(!given)o.key=key(all,Transcribe);
 var shown=(o.bars||[]).length>1||(o.beats||[]).length>1,sure=1;
 var alone=lonely(all);
 // Every note counts here, also those that belong to neither line.
 var pulse=[];all.forEach(function(x){if(x.over>.6)return;var p=pulse[pulse.length-1];if(p&&x.start-p.from<.05){p.to=Math.max(p.to,x.end);return;}if(p)p.to=Math.min(p.to,x.start);pulse.push({struck:true,pitch:x.pitch,from:x.start,to:x.end,level:x.level,clear:1});});
 var form=null;
 if(!shown&&o.form==="blues"){
  form=exports.blues(all,bass,exports.walk(all,bass,Transcribe.beats(pulse,heard.seconds,o.slower)));
  if(form){
   o.beats=form.bars;delete o.begins;delete o.meter;if(!given){o.key=exports.names("Bb")[form.key].replace("Gb","F#");given=true;}shown=true;
  }
 }
 if(!shown&&!alone&&!(o.changes||[]).some(function(c){return c.meter;})){
  // One line of beginnings from everybody gives the beat.
  var beats=Transcribe.beats(pulse,heard.seconds,o.slower),every=o.meter&&Transcribe.METERS[o.meter],simple=!every||/^[2-6]\/4$/.test(o.meter);
  var found=simple&&exports.downbeat(all,bass,beats,every?[every.beats]:[4,3]);
  // The bar begins where the player says, if those marks agree with each other.
  if(found&&o.begins&&o.begins.length){
   var places=o.begins.map(function(b){var t=b.time,near=0;beats.forEach(function(x,i){if(Math.abs(x-t)<Math.abs(beats[near]-t))near=i;});var p=near-(b.at-1)/2;return ((Math.round(p)%found.every)+found.every)%found.every;});
   found=places.every(function(p){return p===places[0];})&&o.begins.every(function(b){return b.at%1===0&&b.at%2===1;})?{every:found.every,first:places[0],sure:1}:null;
  }
  if(found){
   delete o.begins;
   var step=beats.length>1?(beats[beats.length-1]-beats[0])/(beats.length-1):.6,times=[],k;for(k=found.first;k<beats.length;k+=found.every)times.push(beats[k]);
   var last=main[main.length-1],lastBeat=beats.length-1-(beats.length-1-found.first)%found.every;times.push(times[times.length-1]+found.every*step);while(times.length>2&&times[times.length-2]>last.end-.05)times.pop();
   if(times.length>1){o.bars=times;o.meter=found.every+"/4";sure=Math.min(1,found.sure*1.5);}
  }
 }
 delete o.slower;
 var result=Transcribe.write({notes:shape(main),seconds:heard.seconds},o),other=null;
 if(what==="both"&&bass.length)try{other=Transcribe.write({notes:shape(bass),seconds:heard.seconds},Object.assign({},o,{smallest:result.smallest,bars:o.bars||result.marks.map(function(m){return m.time;}).concat(tail(result)),beats:form?o.beats:undefined,begins:undefined,from:undefined,to:undefined,meter:o.meter||result.bars[0].meter}));}catch(e){}
 if(sure<1)result.sure=Math.min(result.sure,sure);
 var head=result.abc.split("\n"),at=head.findIndex(function(l){return /^K:/.test(l);}),body=function(abc){var l=abc.split("\n"),i=l.findIndex(function(x){return /^K:/.test(x);});return l.slice(i+1).join(" ").replace(/\|\]\s*$/,"").split("|").map(function(b){return b.trim();}).filter(Boolean);};
 var units=function(b){var s=0;b.replace(/\[[A-Za-z]:[^\]]*\]/g,"").replace(/[A-Ga-gz][,']*(\d*)/g,function(x,n){s+=Number(n||1);return x;});return s;};
 var bars=body(result.abc),low=other&&together(result,other,bars,body(other.abc),units);
 var names=exports.names(head[at].slice(2)),scale=Transcribe.scale(Transcribe.readKey(head[at].slice(2))),ends=result.marks.map(function(m){return m.time;}).concat(tail(result));
 // The first bar may be an upbeat: its first mark is where the sound begins.
 var spans=bars.map(function(b,i){var from=ends[i],to=ends[i+1]===undefined?from+(ends[1]-ends[0]):ends[i+1],meter=(result.bars[i]||result.bars[0]).meter;return {from:from,to:to,middle:/^(4\/4|6\/8|12\/8|2\/2)$/.test(meter)?(from+to)/2:0};});
 var harmony=alone?spans.map(function(){return [];}):exports.harmony(all,bass,spans,scale,what==="bass"?null:melody),before="";
 if(form)harmony=spans.map(function(s){var x=0,best=9;form.bars.forEach(function(b,i){var d=Math.abs(b[0]-s.from);if(d<best){best=d;x=i;}});return exports.bluesBar(all,bass,form.key,form.places[x],s.from,s.to,s.middle);});
 result.chords=[];
 bars=bars.map(function(b,i){
  var n=units(b),list=[];harmony[i].forEach(function(h,y){
   if(!h.chord)return;
   // An echo is no chord: at least two notes must begin here.
   var span=spans[i],long=span.to-span.from,from=span.from+h.at*long,to=harmony[i][y+1]?from+long/2:span.to;if(all.filter(function(x){return x.over<.6&&x.start>from-.1&&x.start<to-.1;}).length<2)return;
   var name=exports.name(h.chord,names);if(name===before)return;before=name;list.push({at:Math.round(h.at*n),text:name});result.chords.push({bar:i+1,at:h.at,text:name});});
  return Transcribe.symbols(b,list);
 });
 // The chords know the key better than the notes alone: which key do they belong
 // to, and where does the tune begin, rest and end?
 if(!given){var better=exports.tonic(harmony,o.key,Transcribe);if(better!==o.key)return exports.write(heard,Object.assign({},options,{key:better}),Transcribe);}
 var rows=function(list){var out=[];for(var i=0;i<list.length;i+=4)out.push(list.slice(i,i+4).join(" | ")+(i+4>=list.length?" |]":" |"));return out;};
 if(what==="bass")head[at]+=" clef=bass";
 if(low){
  var top=rows(bars),down=rows(low),lines=[];top.forEach(function(l,i){lines.push("[V:1] "+l,"[V:2] "+down[i]);});
  result.abc=head.slice(0,at).concat("%%score { 1 | 2 }","V:1 clef=treble","V:2 clef=bass",head[at],lines).join("\n")+"\n";
 }else result.abc=head.slice(0,at+1).concat(rows(bars)).join("\n")+"\n";
 result.what=what;result.alone=alone;if(form)result.form={places:form.places,fit:form.fit};return result;
};
exports.tonic=function(harmony,now,Transcribe){
 var list=[];harmony.forEach(function(bar){bar.forEach(function(h){if(h.chord)list.push(h.chord);});});if(list.length<4)return now;
 var same=function(c,k){return c.root===k.root&&/^m(?!aj)/.test(c.type)===!!k.minor;},best=now,top=-1;
 Transcribe.KEYS.forEach(function(name){
  var k=Transcribe.readKey(name),scale=Transcribe.scale(k),fit=0,home=0;
  list.forEach(function(c){
   var tones=exports.TYPES.find(function(t){return t[0]===c.type;})[1].slice(0,3),inside=tones.filter(function(t){return scale[(c.root+t)%12];}).length;
   fit+=inside===3?1:k.minor&&c.root===(k.root+7)%12?1:0;if(same(c,k))home++;
  });
  var score=fit/list.length*4+home/list.length+(same(list[0],k)?.35:0)+(same(list[list.length-1],k)?.5:0)+(name===now?.3:0);
  if(score>top+1e-9){top=score;best=name;}
 });
 return best;
};
// ---- the bass keeps the time ----
// Beats from everybody follow the solo and lose their way when the player holds
// back. A walking bass shows every beat. beats: a first guess, for the speed.
// bass: the bass line. all: every note. Gives new beats, or the old ones when
// the bass does not walk.
var W=exports.W={stiff:9,bass:1,other:.25,none:.45,swing:.8};
exports.walk=function(all,bass,beats){
 if(beats.length<12)return beats;
 var gaps=beats.slice(1).map(function(b,i){return b-beats[i];}).sort(function(a,b){return a-b;}),P=gaps[gaps.length>>1],steps=0,i,j;
 for(i=1;i<bass.length;i++){var g=(bass[i].start-bass[i-1].start)/P;if(g>.75&&g<1.35)steps++;}
 if(steps<beats.length*.4)return beats;
 // Where something begins, and how much it says about the beat.
 var spots=[];function add(t,w){var x=spots.find(function(s){return Math.abs(s.t-t)<.045;});if(x){x.w=Math.max(x.w,w);if(w===W.bass)x.t=t;}else spots.push({t:t,w:w});}
 bass.forEach(function(b){add(b.start,W.bass);});all.forEach(function(n){if(n.over<.5&&n.on>.5)add(n.start,W.other);});
 // A beat where nobody begins lies evenly between its neighbours.
 spots.slice().forEach(function(x){[P*.97,P*1.03].forEach(function(d){var b=x.t+d;if(b<beats[beats.length-1]&&!spots.some(function(s){return Math.abs(s.t-b)<.035;}))spots.push({t:b,w:-W.none});});});
 beats.forEach(function(b){if(!spots.some(function(s){return Math.abs(s.t-b)<.12;}))spots.push({t:b,w:-W.none});});
 spots.sort(function(a,b){return a.t-b.t;});
 var best=spots.map(function(){return null;}),end=spots[spots.length-1].t;
 // The speed is part of the state: it may change, but not from one beat to the next.
 var speeds=[];for(i=-9;i<=6;i++)speeds.push(P/Math.pow(2,i/18));
 for(i=0;i<spots.length;i++){
  best[i]=speeds.map(function(){return {score:spots[i].t<beats[0]+4*P?spots[i].w:-1e9,from:-1,speed:0};});
  for(j=i-1;j>=0&&spots[i].t-spots[j].t<P*2;j--){
   var gap=spots[i].t-spots[j].t;if(gap<P*.6)continue;
   // Swing is long and then short. Short and then long means that the beat has
   // been put on the note between the beats.
   var sway=0;for(var c=j+1;c<i;c++){var part=(spots[c].t-spots[j].t)/gap;if(spots[c].w>0){if(part>.27&&part<.46)sway=Math.min(sway,-1);else if(part>.54&&part<.73)sway=sway||1;}}
   for(var a=0;a<speeds.length;a++){var miss=Math.log2(gap/speeds[a]);if(Math.abs(miss)>.3)continue;
    for(var b=Math.max(0,a-2);b<=Math.min(speeds.length-1,a+2);b++){var v=best[j][b].score+spots[i].w-W.stiff*miss*miss+W.swing*sway-.05*(a-b)*(a-b);if(v>best[i][a].score)best[i][a]={score:v,from:j,speed:b};}
   }
  }
 }
 var at=-1,sp=0,top=-1e9;for(i=0;i<spots.length;i++)if(spots[i].t>end-3*P)for(a=0;a<speeds.length;a++)if(best[i][a].score>top){top=best[i][a].score;at=i;sp=a;}
 var out=[];while(at>=0){out.unshift(spots[at].t);var q=best[at][sp];at=q.from;sp=q.speed;}
 return out.length>=beats.length*.7?out:beats;
};

// ---- twelve-bar blues ----
// The form says which chord belongs in which bar, so the bars can be found even
// when bass and solo hide them. Each bar has its usual chord first and then the
// common other ones: [steps above the key, type].
var I=[0,"7"],IV=[5,"7"],V=[7,"7"],VI=[9,"7"],FORM=[[I],[IV,I],[I],[I],[IV],[IV,[6,"dim"]],[I],[I,VI],[V,[2,"m7"],[2,"7"]],[V,IV],[I],[I,V]];
var B=exports.B={bass:.5,slip:2,hold:1.2,other:.06,lost:.35};
function tones(c){return exports.TYPES.find(function(t){return t[0]===c[1];})[1];}
// beats: times. Gives {key:0-11, fit, downs:[beat numbers], places:[bar 0-11]}.
exports.blues=function(notes,bass,beats){
 var n=beats.length,v=[],low=[],i,p;if(n<44)return null;
 for(i=0;i<n;i++){
  var a=beats[i],z=i+1<n?beats[i+1]:a+(a-beats[i-1]),x=exports.sound(notes,a,z,null),sum=0;for(p=0;p<12;p++)sum+=x[p];
  for(p=0;p<12;p++)x[p]=sum?x[p]/sum:0;v.push(sum<.2?null:x);
  var b=bass.find(function(y){return Math.abs(y.start-a)<.16;});low.push(b?b.pitch%12:-1);
 }
 // How well a chord explains one beat, and its bass on the first of a bar.
 function fits(k,c,i,first){
  if(!v[i])return 0;var t=tones(c),has=0;t.forEach(function(x){has+=v[i][(k+c[0]+x)%12];});
  var g=has-.5;if(first&&low[i]>=0){var step=(low[i]-k-c[0]+24)%12;g+=step===0?B.bass:t.indexOf(step)>=0?B.bass*.4:-B.bass*.3;}return g;
 }
 var best=null;
 for(var k=0;k<12;k++){
  var score=new Float64Array(48).fill(-1e9),trace=[];
  for(i=0;i<n;i++){
   var next=new Float64Array(48),from=new Int16Array(48);
   for(p=0;p<48;p++){
    var top=-1e9;FORM[p>>2].forEach(function(c,j){top=Math.max(top,fits(k,c,i,p%4===0)-(j?B.other:0));});
    // A beat too many or too few happens. Where the bass is silent the player may
    // simply hold the beat before.
    var way=score[(p+47)%48],at=(p+47)%48;if(i){var stay=low[i]<0?B.hold:B.slip;if(score[p]-stay>way){way=score[p]-stay;at=p;}if(score[(p+46)%48]-B.slip>way){way=score[(p+46)%48]-B.slip;at=(p+46)%48;}}else{way=p<5||p===47?0:-B.lost*4;at=-1;}
    next[p]=way+top;from[p]=at;
   }
   trace.push(from);score=next;
  }
  for(p=0;p<48;p++)if(!best||score[p]>best.score){
   var path=[],q=p;for(i=n-1;i>=0;i--){path.unshift(q);q=trace[i][q];}best={score:score[p],key:k,path:path};
  }
 }
 var downs=[],places=[];best.path.forEach(function(p,i){var old=i?best.path[i-1]:-1;if(old<0?p%4===0:(p>>2)!==(old>>2)){downs.push(i);places.push(p>>2);}});
 // The beats of each bar. One that the player held on to is one long beat, and
 // one that was not heard lies in the middle.
 var bars=[],step=beats.length>1?(beats[n-1]-beats[0])/(n-1):.6;
 best.path.forEach(function(p,i){
  var old=i?best.path[i-1]:-1;if(i&&p===old)return;
  if(i&&p===(old+2)%48&&bars.length){var between=(beats[i]+beats[i-1])/2;if((p+47)%4===0)bars.push([between]);else bars[bars.length-1].push(between);}
  if(old<0?p%4===0:p%4===0)bars.push([beats[i]]);else if(bars.length)bars[bars.length-1].push(beats[i]);
 });
 if(bars.length)for(var last=bars[bars.length-1];last.length<4;)last.push(last[last.length-1]+step);
 return {key:best.key,fit:best.score/n,downs:downs,places:places,bars:bars};
};
// The chords of one bar of the blues: one, or two when the halves differ.
exports.bluesBar=function(notes,bass,key,place,from,to,middle){
 function pick(a,z,turn){
  var v=exports.sound(notes,a,z,null),sum=0,p,best=null;for(p=0;p<12;p++)sum+=v[p];if(sum<.25)return null;
  var low=null,most=.2;bass.forEach(function(b){var d=Math.min(z,b.end)-Math.max(a,b.start);d=d/(z-a)+(Math.abs(b.start-a)<.12?1:0);if(d>most){most=d;low=b.pitch%12;}});
  FORM[place].concat(turn&&place>9?[VI,[2,"m7"],V,I]:[]).forEach(function(c,j){
   var root=(key+c[0])%12,t=tones(c),has=0;t.forEach(function(x){has+=v[(root+x)%12]/sum;});
   var g=has+(low===root?.2:low!==null&&t.indexOf((low-root+12)%12)>=0?.07:0)-(j?.08:0);if(!best||g>best.score)best={root:root,type:c[1],score:g,bass:null};
  });
  return best;
 }
 var whole=pick(from,to),out=[{at:0,chord:whole}];if(!middle||!whole)return out;
 var a=pick(from,middle,true),b=pick(middle,to,true);
 if(a&&b&&(a.root!==b.root||a.type!==b.type)&&(a.score+b.score)/2>whole.score+(place>9||place===7?.04:.12))out=[{at:0,chord:a},{at:.5,chord:b}];
 return out;
};

// The two voices may begin and end in different bars. They get the same bars, with
// rests where one of them is silent. Changes the melody's bars, gives the bass's.
function silence(n){var out=[];[16,12,8,6,4,3,2,1].forEach(function(v){while(n>=v){out.push("z"+(v>1?v:""));n-=v;}});return out.join(" ");}
function together(result,other,bars,low,units){
 if(bars.length!==result.marks.length||low.length!==other.marks.length)return null;
 var T=result.marks.map(function(m){return m.time;}).concat(tail(result)),step=T[1]-T[0],up=T.length>2?T[2]-T[1]:step,full=units(bars[Math.min(1,bars.length-1)]),first=other.marks[0].time,end=T[T.length-1],before=0,i;
 // Bass bars before the melody begins, and after it has ended.
 while(before<other.marks.length&&(before+1<other.marks.length?other.marks[before+1].time:first+up)<=T[0]+.05)before++;
 var ahead=other.marks.slice(0,before),after=other.marks.filter(function(m){return m.time>end-.1*step;});
 // One last lonely bass note is an echo.
 var rest=low.slice(low.length-after.length).join(" ").match(/[A-Ga-g][,']*\d*(?!\d|-)/g)||[];if(after.length&&rest.length<2){low.length-=after.length;after=[];}
 if(ahead.length)bars[0]=fill(bars[0],full-units(bars[0]),true);
 ahead.slice().reverse().forEach(function(m){bars.unshift(silence(full));result.marks.unshift({time:m.time});result.bars.unshift(result.bars[0]);});
 after.forEach(function(m){bars.push(silence(full));result.marks.push({time:m.time});result.bars.push(result.bars[result.bars.length-1]);});
 result.marks.forEach(function(m,x){m.measure=x+1;m.visit=x;});
 var used=0,out=bars.map(function(b,x){
  var from=result.marks[x].time,to=x+1<bars.length?result.marks[x+1].time:from+up,hit=-1;
  other.marks.slice(0,low.length).forEach(function(m,y){var next=y+1<other.marks.length?other.marks[y+1].time:m.time+up,mid=y?(m.time+next)/2:next-.05;if(hit<0&&mid>from&&mid<=to)hit=y;});
  if(hit<0)return silence(units(b));used++;
  var n=units(b)-units(low[hit]);if(n<0){if(x)return null;bars[0]=fill(b,-n,true);return low[hit];}
  return fill(low[hit],n,hit===0);
 });
 return used===low.length&&out.every(function(b){return b!==null;})?out:null;
}
function fill(bar,n,front){return n>0?(front?silence(n)+" "+bar:bar+" "+silence(n)):bar;}
// Where the last bar ends, when nobody has said so.
function tail(result){var t=result.marks.map(function(m){return m.time;}),n=t.length;return n>1?[t[n-1]+(t[n-1]-t[n-2])]:[t[0]+2];}
})();
