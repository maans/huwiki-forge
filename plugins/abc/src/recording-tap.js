/*\
title: $:/plugins/huwiki/abc/recording-tap.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Tap a local recording at the first beat of each written bar, or on every
// beat. Performance visits, not only bar numbers, distinguish repeated bars.
function cleanOrder(order,count){
 var n=Math.max(1,Math.min(2000,Math.floor(Number(count)||1))),seq=Array.isArray(order)?order:[];
 seq=seq.map(function(v){return Math.floor(Number(v));}).filter(function(v){return Number.isInteger(v)&&v>=1&&v<=n;}).slice(0,20000);
 return seq.length?seq:Array.from({length:n},function(_,i){return i+1;});
}
function session(order,count,beats){
 var largest=Array.isArray(order)?order.reduce(function(n,value){return Math.max(n,Math.floor(Number(value)||0));},0):0;
 var sequence=cleanOrder(order,Math.max(Number(count)||1,largest)),perBar=Math.max(1,Math.min(12,Math.floor(Number(beats)||4)));
 var mode="bar",index=0,beat=1,history=[],last=-Infinity,started=false;
 function current(){return index<sequence.length?{
  measure:sequence[index],visit:index,beat:mode==="hybrid"?(started?Math.min(beat,perBar):1):beat,
  activeStarted:mode==="hybrid"&&started
 }:null;}
 function nextDownbeat(){
  var at=index+(mode==="hybrid"&&started?1:0);
  return at<sequence.length?{measure:sequence[at],visit:at,beat:1}:null;
 }
 function snapshot(){return {index:index,beat:beat,last:last,sequence:sequence.slice(),started:started};}
 function accept(time){
  time=Number(time);return Number.isFinite(time)&&time>=0&&time-last>=0.12;
 }
 function pushMark(value,mark){
  history.push({before:snapshot(),mark:mark});
  last=Number(value);return mark;
 }
 function setMode(value){
  if(value!=="beat"&&value!=="bar"&&value!=="hybrid")return;
  mode=value;beat=1;started=false;history=[];last=-Infinity;
 }
 function setBeats(value){perBar=Math.max(1,Math.min(12,Math.floor(Number(value)||4)));beat=1;started=false;history=[];last=-Infinity;}
 function selectVisit(value){
  var n=Math.floor(Number(value));
  if(!Number.isInteger(n)||n<0||n>=sequence.length)return false;
  index=n;beat=1;started=false;last=-Infinity;return true;
 }
 function selectMeasure(value){
  var measure=Math.floor(Number(value));
  if(!Number.isInteger(measure)||measure<1||measure>Math.max(Number(count)||1,largest))return false;
  // Clicking the already playing bar after its T must mean its NEXT
  // occurrence (or an intentional repetition), never overwrite that bar's
  // downbeat after Y beats have already been recorded.
  var next=index+(mode==="hybrid"&&started?1:0);
  var at=sequence.findIndex(function(v,i){return i>=next&&v===measure;});
  if(at<0){sequence.splice(next,0,measure);at=next;}
  index=at;beat=1;started=false;last=-Infinity;return true;
 }
 function mark(value){
  if(mode==="hybrid")return markDownbeat(value);
  var time=Number(value),pos=current();
  if(!pos||!accept(time))return null;
  var result={time:Math.round(time*100)/100,measure:pos.measure,visit:pos.visit};
  if(mode==="beat")result.beat=pos.beat;
  pushMark(time,result);
  if(mode==="bar"||beat>=perBar){index++;beat=1;}
  else beat++;
  return result;
 }
 // T always identifies a bar downbeat. Y can only fill in beats 2..N of
 // that bar. A later T skips any unrecorded offbeats, so bar-only tapping
 // remains as simple as before.
 function markDownbeat(value){
  var time=Number(value),next=index+(started?1:0);
  if(!accept(time)||next>=sequence.length)return null;
  var result={time:Math.round(time*100)/100,measure:sequence[next],visit:next,beat:1};
  pushMark(time,result);
  index=next;started=true;beat=2;
  return result;
 }
 function markOffbeat(value){
  var time=Number(value);
  if(!started||beat>perBar||!accept(time)||index>=sequence.length)return null;
  var result={time:Math.round(time*100)/100,measure:sequence[index],visit:index,beat:beat};
  pushMark(time,result);beat++;return result;
 }
 // Resume a saved take from its final marker without losing earlier taps.
 // Repeats use visit IDs; a Y after reload is assigned to the correct
 // beat and the next T can continue into a newly added fifth pass.
 function restore(marks){
  var valid=(Array.isArray(marks)?marks:[]).filter(function(m){
   var v=Number(m.visit),b=Number(m.beat)||1;
   return Number.isInteger(v)&&v>=0&&v<sequence.length&&
    sequence[v]===Number(m.measure)&&Number.isInteger(b)&&b>=1&&b<=perBar&&
    Number.isFinite(Number(m.time))&&Number(m.time)>=0;
  }).sort(function(a,b){return Number(a.time)-Number(b.time);});
  if(!valid.length)return false;
  var lastMark=valid[valid.length-1];
  index=Number(lastMark.visit);beat=Math.min(perBar+1,(Number(lastMark.beat)||1)+1);
  started=true;last=Number(lastMark.time);history=[];
  return true;
 }
 function undo(){
  if(!history.length)return null;
  var record=history.pop(),old=record.before;
  index=old.index;beat=old.beat;sequence=old.sequence;last=old.last;started=old.started;
  return record.mark;
 }
 return {
  mark:mark,markDownbeat:markDownbeat,markOffbeat:markOffbeat,undo:undo,
  current:current,nextDownbeat:nextDownbeat,
  selectVisit:selectVisit,selectMeasure:selectMeasure,restore:restore,
  setMode:setMode,setBeats:setBeats,
  getMode:function(){return mode;},
  getBeats:function(){return perBar;},
  getOrder:function(){return sequence.slice();},
  getVisit:function(){return index;},
  lastMark:function(){return history.length?history[history.length-1].mark:null;},
  historyLength:function(){return history.length;}
 };
}
exports.cleanOrder=cleanOrder;
exports.session=session;
})();