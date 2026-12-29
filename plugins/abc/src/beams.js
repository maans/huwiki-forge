/*\
title: $:/plugins/huwiki/abc/beams.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// In ABC a space between short notes also breaks their beam. Tunes typed or
// converted with a space between every note then show loose flags. This joins
// them by the beat, for display only. Each space becomes a back-tick, which ABC
// ignores, so every note keeps its place in the text and clicks still match.
//
// A tune that has a beam anywhere, or lyrics below the notes, is left as written:
// there the writer decides. Write %%forge-beams auto or %%forge-beams written
// in the tune to choose.
var EPS=1e-6;
exports.choice=function(source){var m=/^%%forge-beams[ \t]+(auto|written)\b/im.exec(source);return m?m[1].toLowerCase():"";};
// Length of one beam group in whole notes. 0 means: do not guess.
exports.group=function(meter){
 if(!meter)return .25;
 if(meter.type==="common_time")return .25;
 if(meter.type==="cut_time")return .5;
 var v=meter.value&&meter.value.length===1&&meter.value[0];if(!v)return 0;
 var n=Number(v.num),d=Number(v.den);if(!(n>0&&d>0)||!Number.isInteger(n))return 0;
 if(d===8||d===16)return n%3===0?3/d:n%2===0&&d===8?.25:0;
 return d===4?.25:d===2?.5:0;
};
function setMeter(s,meter){var v=meter.value&&meter.value[0];s.group=exports.group(meter);s.halves=meter.type==="common_time"||!!v&&Number(v.num)===4&&Number(v.den)===4;}
function parts(source){return /(^|\n)X:/.test(source)?source.split(/(?=^X:)/m):[source];}
function one(ABC,source){
 var choice=exports.choice(source);if(choice==="written")return source;
 if(choice!=="auto"&&/^w:/m.test(source))return source;
 var tune=ABC.parseOnly(source)[0];if(!tune||!tune.lines)return source;
 var state={},joins=[],beamed=false;
 tune.lines.forEach(function(line){(line.staff||[]).forEach(function(staff,si){(staff.voices||[]).forEach(function(events,vi){
  var key=si+":"+vi,s=state[key]||(state[key]={at:0,group:.25,halves:true,triplet:1});
  if(staff.meter)setMeter(s,staff.meter);
  var bar=[];
  function flush(){
   // Four plain quavers that fill half a 4/4 bar share one beam, as in print.
   function half(n){return Math.floor(n.start/.5+EPS);}
   function four(n){var all=bar.filter(function(x){return half(x)===half(n);});return s.halves&&all.length===4&&all.every(function(x){return x.short&&Math.abs(x.length-.125)<EPS;});}
   for(var i=1;i<bar.length;i++){
    var a=bar[i-1],n=bar[i];if(!a.short||!n.short||!s.group)continue;
    var same=Math.floor(a.start/s.group+EPS)===Math.floor(n.start/s.group+EPS);
    if(!same&&!(half(a)===half(n)&&four(n)))continue;
    // Only plain spaces directly before this note may stand between them.
    var from=n.startChar;while(source[from-1]===" ")from--;
    var gap=source.slice(a.endChar-1,n.startChar);
    if(/ /.test(gap)&&!/[\n%|\[\]{}!"+]/.test(gap.slice(1)))joins.push([from,n.startChar]);
   }
   bar=[];
  }
  events.forEach(function(e){
   if(e.el_type==="meter"){flush();setMeter(s,e);return;}
   if(e.el_type==="bar"){flush();s.at=0;return;}
   if(e.el_type!=="note")return;
   if(e.startBeam)beamed=true;
   if(e.startTriplet)s.triplet=Number(e.tripletMultiplier)||1;
   var length=(Number(e.duration)||0)*s.triplet;
   bar.push({short:!e.rest&&!!e.pitches&&e.duration>0&&e.duration<.25-EPS,start:s.at,length:length,startChar:e.startChar,endChar:e.endChar});
   s.at+=length;
   if(e.endTriplet)s.triplet=1;
  });
  flush();
 });});});
 if(!joins.length||beamed&&choice!=="auto")return source;
 var out=source.split("");
 joins.forEach(function(j){for(var i=j[0];i<j[1];i++)if(out[i]===" ")out[i]="`";});
 // ABC reads a space at the end of the note before as part of that note.
 joins.forEach(function(j){for(var i=j[0]-1;i>0&&out[i]===" ";i--)out[i]="`";});
 return out.join("");
}
var cache=new Map();
exports.join=function(ABC,source){
 if(typeof source!=="string"||source.length>400000)return source;
 if(cache.has(source))return cache.get(source);
 var out=source;
 try{out=parts(source).map(function(p){return one(ABC,p);}).join("");if(out.length!==source.length)out=source;}catch(e){out=source;}
 cache.set(source,out);if(cache.size>40)cache.delete(cache.keys().next().value);
 return out;
};
})();
