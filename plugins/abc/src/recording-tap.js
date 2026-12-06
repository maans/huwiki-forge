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
 var mode="bar",index=0,beat=1,history=[],last=-Infinity;
 function current(){return index<sequence.length?{measure:sequence[index],visit:index,beat:beat}:null;}
 function setMode(value){
  if(value!=="beat"&&value!=="bar")return;
  mode=value;beat=1;history=[];last=-Infinity;
 }
 function setBeats(value){perBar=Math.max(1,Math.min(12,Math.floor(Number(value)||4)));beat=1;history=[];last=-Infinity;}
 function selectVisit(value){
  var n=Math.floor(Number(value));
  if(!Number.isInteger(n)||n<0||n>=sequence.length)return false;
  index=n;beat=1;last=-Infinity;return true;
 }
 function selectMeasure(value){
  var measure=Math.floor(Number(value));
  if(!Number.isInteger(measure)||measure<1||measure>Math.max(count,sequence.length))return false;
  var at=sequence.findIndex(function(v,i){return i>=index&&v===measure;});
  if(at<0){sequence.splice(index,0,measure);at=index;}
  index=at;beat=1;last=-Infinity;return true;
 }
 function mark(value){
  var time=Number(value),pos=current();
  if(!pos||!Number.isFinite(time)||time<0||time-last<0.12)return null;
  history.push({before:{index:index,beat:beat,last:last,sequence:sequence.slice()}});
  last=time;
  var result={time:Math.round(time*100)/100,measure:pos.measure,visit:pos.visit};
  if(mode==="beat")result.beat=pos.beat;
  if(mode==="bar"||beat>=perBar){index++;beat=1;}
  else beat++;
  history[history.length-1].mark=result;
  return result;
 }
 function undo(){
  if(!history.length)return null;
  var record=history.pop(),old=record.before;
  index=old.index;beat=old.beat;sequence=old.sequence;last=old.last;
  return record.mark;
 }
 return {
  mark:mark,undo:undo,current:current,
  selectVisit:selectVisit,selectMeasure:selectMeasure,
  setMode:setMode,setBeats:setBeats,
  getMode:function(){return mode;},
  getBeats:function(){return perBar;},
  getOrder:function(){return sequence.slice();},
  getVisit:function(){return index;},
  historyLength:function(){return history.length;}
 };
}
exports.cleanOrder=cleanOrder;
exports.session=session;
})();