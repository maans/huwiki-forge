/*\
title: $:/plugins/huwiki/audiosuite-abc/roll.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Changes made in the piano roll, written in the ABC text. Pure functions.
// One rule holds everywhere: a bar stays exactly as long as it was. A shorter
// note leaves a rest, and a longer one takes from what comes after it.
// Every other note keeps its sound, also when an accidental comes or goes.
// Errors are short codes. The view explains them.
var EPS=1e-6;
// Lengths that are one ordinary note or rest, dotted ones included.
var LENGTHS=[1/64,1/32,3/64,1/16,3/32,1/8,3/16,1/4,3/8,1/2,3/4,1,3/2,2];
exports.LENGTHS=LENGTHS;
function fail(code){var e=new Error(code);e.roll=true;throw e;}
function ordinary(d){return LENGTHS.some(function(x){return Math.abs(x-d)<EPS;});}
// The ordinary length nearest to what was asked for.
exports.nearest=function(d,smallest,largest){
 var best=0;
 LENGTHS.forEach(function(x){if(x<(smallest||0)-EPS||x>(largest===undefined?2:largest)+EPS)return;if(!best||Math.abs(x-d)<Math.abs(best-d))best=x;});
 return best;
};
// A rest of any length as ordinary rests, the shortest first.
function rests(d){
 var out=[];
 for(var i=LENGTHS.length-1;i>=0&&d>EPS;i--)while(d>=LENGTHS[i]-EPS){out.unshift(LENGTHS[i]);d-=LENGTHS[i];}
 if(d>EPS)fail("rhythm");return out;
}
function suffix(r){
 var den=1;while(Math.abs(r*den-Math.round(r*den))>EPS&&den<4096)den*=2;
 if(Math.abs(r*den-Math.round(r*den))>EPS)fail("rhythm");
 var num=Math.round(r*den);while(den>1&&num%2===0){num/=2;den/=2;}
 return den===1?(num===1?"":String(num)):(num===1?"":num)+"/"+(den===2&&num===1?"":den);
}
function amount(s){
 var m=/^(\d*)(\/*)(\d*)$/.exec(s);if(!m)fail("text");
 return (m[1]?Number(m[1]):1)/(m[3]?Number(m[3]):Math.pow(2,m[2].length));
}
// modules: {ABC, Model, Entry} from ABC Musik.
// Every note and rest in the text with its place: bar, start in the bar, length.
exports.read=function(modules,Align,source,plan){
 var tune=modules.ABC.parseOnly(source)[0],map=modules.Model.build(source,tune),places=Align.places(modules.Plan.collect(tune).voices),items=[],voices=[];
 map.events.forEach(function(ev){
  var place=places.get(ev.start);if(!place)return;
  if(voices.indexOf(ev.voice)<0)voices.push(ev.voice);
  var common={event:ev,voice:ev.voice,measure:place.measure,at:place.at,length:place.length};
  ev.notes.forEach(function(n){items.push(Object.assign({id:n.start,kind:"note",midi:n.midi,item:n},common));});
  if(ev.rest&&!ev.notes.length)items.push(Object.assign({id:ev.rest.start,kind:"rest",item:ev.rest},common));
 });
 // A tie makes one sounding note of several written ones.
 items.forEach(function(x,i){
  if(x.kind!=="note")return;var p=(x.event.el.pitches||[]).filter(function(p){return p.pitch===x.item.pitch.d;})[0];
  if(!p||!p.startTie)return;
  for(var j=i+1;j<items.length;j++){var y=items[j];if(y.voice!==x.voice||y.event===x.event)continue;
   if(y.kind==="note"&&y.item.pitch.d===x.item.pitch.d){x.next=y.id;y.previous=x.id;break;}
   if(y.event.start>x.event.end+200)break;
   if(items.slice(i+1,j).some(function(z){return z.voice===x.voice&&z.event!==x.event&&z.event!==y.event;}))break;
  }
 });
 voices.sort();items.forEach(function(x){x.part=voices.indexOf(x.voice);});
 return {source:source,map:map,items:items,voices:voices,find:function(id){return items.filter(function(x){return x.id===id;})[0];}};
};
// The unit note length where the event stands.
function unit(modules,source,ev){
 var re=/(?:^|\n)L:\s*(\d+)\s*\/\s*(\d+)|\[L:\s*(\d+)\s*\/\s*(\d+)\s*\]/g,m,value=0,before=source.slice(0,ev.start);
 while((m=re.exec(before)))value=Number(m[1]||m[3])/Number(m[2]||m[4]);
 if(value>0)return value;
 return modules.ABC.parseOnly(source)[0].getBarLength()<.75?1/16:1/8;
}
// The parts of an event's text: what stands before, the note or chord, its
// length, and what stands after.
function split(modules,source,x){
 var ev=x.event,text=source.slice(ev.start,ev.end),el=ev.el;
 if(el.startTriplet||el.endTriplet||el.tripletMultiplier||Math.abs(x.length-el.duration)>EPS)fail("tuplet");
 var m=/^((?:\s|"(?:\\.|[^"\\])*"|![^!\n]*!|\+[^+\n]*\+|\{[^}\n]*\}|\[[A-Za-z]:[^\]\n]*\]|[.~HLMOPSTuv(])*)(\[[^\]\n]*\]|(?:\^{1,2}|_{1,2}|=)?[A-Ga-g][,']*|[zx])(\d*\/*\d*)([-)]*)(\s*)$/.exec(text);
 if(!m)fail("text");
 var u=unit(modules,source,ev);
 if(Math.abs(amount(m[3])*u-el.duration)>EPS)fail("tuplet");
 return {start:ev.start,end:ev.end,before:m[1],core:m[2],after:m[4],space:m[5],unit:u,duration:el.duration,chordSymbol:/"/.test(m[1])};
}
function spelled(Model,d,acc){return (acc>0?"^".repeat(acc):acc<0?"_".repeat(-acc):"=")+Model.name(d);}
// Letter and accidental for a sounding pitch, as the key would write it.
function spell(Model,item,midi,down){
 var want=midi-(item.transpose||0),letters="CDEFGAB",key=item.key||{},keys=Object.keys(key),flats=keys.some(function(k){return key[k]<0;}),sharps=keys.some(function(k){return key[k]>0;}),best=null;
 for(var d=-28;d<=42;d++){
  var letter=letters[((d%7)+7)%7],acc=want-Model.midi(d,0),inKey=key[letter]||0;if(Math.abs(acc)>1)continue;
  var cost=acc===inKey?0:acc===0?1:(acc<0)===(flats||!sharps&&!!down)?2:3;
  if(!best||cost<best.cost)best={d:d,acc:acc,cost:cost};
 }
 if(!best)fail("range");return best;
}
exports.spell=spell;
// Make the edits, and add the accidentals that keep every note as it should
// sound. An edit is {start,end,value,notes:[{at,midi,d,transpose}]}.
function settle(modules,source,edits,options){
 var Model=modules.Model,before=Model.build(source,modules.ABC.parseOnly(source)[0]),edited=edits.map(function(e){return Object.assign({},e,{notes:(e.notes||[]).map(function(n){return Object.assign({},n);})});});
 var inside=function(n){return edited.some(function(e){return !e.extra&&n.start>=e.start&&n.start<e.end;});};
 var others=before.items.filter(function(i){return i.kind==="note"&&!inside(i);});
 function assemble(){
  var list=edited.slice().sort(function(a,b){return a.start-b.start;}),out="",at=0;
  list.forEach(function(e){out+=source.slice(at,e.start);e.now=out.length;out+=e.value;at=e.end;});
  return {text:out+source.slice(at),offset:function(p){var d=0;list.forEach(function(e){if(e.end<=p)d+=e.value.length-(e.end-e.start);});return p+d;}};
 }
 for(var round=0;round<6;round++){
  var next=assemble(),tune=modules.ABC.parseOnly(next.text)[0],after=Model.build(next.text,tune),notes={},wrong=0;
  after.items.forEach(function(i){if(i.kind==="note")notes[i.start]=i;});
  var expected=others.length+edited.reduce(function(n,e){return n+(e.extra?0:e.notes.length);},0);
  if(Object.keys(notes).length!==expected)fail("text");
  others.forEach(function(n){
   if(n.percussion)return;
   var extra=edited.filter(function(e){return e.extra&&e.start===n.start;})[0],now=notes[extra?extra.now:next.offset(n.start)];if(!now)fail("text");
   if(now.midi===n.midi)return;wrong++;
   if(extra)fail("text");
   edited.push({extra:true,start:n.start,end:n.end,value:spelled(Model,n.pitch.d,n.midi-(n.transpose||0)-Model.midi(n.pitch.d,0)),notes:[]});
  });
  edited.forEach(function(e){if(!e.extra)e.notes.slice().sort(function(a,b){return b.at-a.at;}).forEach(function(n){
   var now=notes[e.now+n.at];if(!now)fail("text");if(now.midi===n.midi)return;wrong++;
   if(n.marked)fail("text");
   var plain=Model.name(n.d),full=spelled(Model,n.d,n.midi-(n.transpose||0)-Model.midi(n.d,0));
   e.value=e.value.slice(0,n.at)+full+e.value.slice(n.at+plain.length);n.marked=true;
   e.notes.forEach(function(o){if(o.at>n.at)o.at+=full.length-plain.length;});
  });});
  if(!wrong)break;
 }
 if(wrong)fail("text");
 // Lyrics belong to notes. They must not move to other notes.
 if(/^w:/m.test(source)&&!(options&&options.samePlaces)){
  var words=function(list){return list.map(function(i){return JSON.stringify((i.event.el.lyric||[]).map(function(l){return [l.syllable,l.divider];}));});};
  var was=words(others),now=words(others.map(function(n){var extra=edited.filter(function(e){return e.extra&&e.start===n.start;})[0];return notes[extra?extra.now:next.offset(n.start)];}));
  if(was.join()!==now.join())fail("lyrics");
 }
 return {source:next.text,edits:edited,offset:next.offset,places:edited.filter(function(e){return !e.extra;}).map(function(e){return e.notes.map(function(n){return e.now+n.at;});})};
}
function total(modules,Align,source){
 var sums={},r=exports.read(modules,Align,source),seen={};
 r.items.forEach(function(x){var k=x.voice+":"+x.event.start;if(seen[k])return;seen[k]=true;var b=x.voice+"/"+x.measure;sums[b]=(sums[b]||0)+x.length;});
 return Object.keys(sums).sort().map(function(k){return k+"="+Math.round(sums[k]*1e5);}).join();
}
function guard(modules,Align,source,result){
 if(total(modules,Align,source)!==total(modules,Align,result.source))fail("text");
 return result;
}
// The sounding pitch a note would get.
exports.target=function(Model,x,by){
 var n=x.item;if(!by.steps)return n.midi+(by.semitones||0);if(n.percussion)return n.midi+by.steps;
 var d=n.pitch.d+by.steps;return Model.midi(d,(n.key||{})["CDEFGAB"[((d%7)+7)%7]]||0)+(n.transpose||0);
};
// Move notes. by: {steps} along the scale, or {semitones}. ids are the places
// of the notes in the text. Returns {source, ids} with the new places.
exports.move=function(modules,Align,source,ids,by){
 var Model=modules.Model,r=exports.read(modules,Align,source),chosen={};
 ids.forEach(function(id){
  // Tied notes sound as one, and move as one.
  for(var x=r.find(id);x&&x.previous!==undefined&&!chosen[x.previous];)x=r.find(x.previous);
  for(;x&&x.kind==="note"&&!chosen[x.id];x=r.find(x.next))chosen[x.id]=x;
 });
 var list=Object.keys(chosen).map(function(k){return chosen[k];});if(!list.length)fail("nothing");
 var edits=list.map(function(x){
  var n=x.item,to;
  if(by.steps)to={d:n.pitch.d+by.steps,midi:exports.target(Model,x,by)};
  else{var midi=n.midi+by.semitones;to={d:spell(Model,n,midi,by.semitones<0).d,midi:midi};}
  if(to.d<-28||to.d>42)fail("range");
  return {id:x.id,start:n.start,end:n.end,value:Model.name(to.d),notes:[{at:0,midi:to.midi,d:to.d,transpose:n.transpose}]};
 });
 var out=settle(modules,source,edits,{samePlaces:true}),places={};
 edits.forEach(function(e,i){places[e.id]=out.places[i][0];});
 return {source:out.source,ids:ids.map(function(id){return places[id];}).filter(function(x){return x!==undefined;})};
};
function heads(modules,x,at){
 return x.event.notes.map(function(n){return {at:at+(n.start-x.core),midi:n.midi,d:n.pitch.d,transpose:n.transpose};});
}
// Text for an event again with another length. Notes keep their accidentals.
function again(x,part,duration,tie){
 var head=part.before+part.core,value=head+suffix(duration/part.unit)+(tie?part.after:part.after.replace(/-/g,""));
 return {value:value,notes:x.event.notes.map(function(n){return {at:n.start-part.start+0,midi:n.midi,d:n.pitch.d,transpose:n.transpose,marked:!!n.pitch.acc,text:n.value};})};
}
function silence(duration,u,beside){
 // Short rests stay under the beam. Longer ones stand by themselves.
 var text=rests(duration).map(function(d){return "z"+suffix(d/u);});
 return text.join(duration<.25-EPS&&beside?"":" ");
}
// The events after x in its voice and bar.
function following(r,x){
 var seen={};
 return r.items.filter(function(y){if(y.voice!==x.voice||y.measure!==x.measure||y.at<=x.at+EPS||seen[y.event.start])return false;seen[y.event.start]=true;return true;}).sort(function(a,b){return a.at-b.at;});
}
// How long a note can become: rests may be used up, the next note only shortened.
exports.room=function(modules,Align,source,id){
 var r=exports.read(modules,Align,source),x=r.find(id);if(!x)return 0;
 var room=x.length,list=following(r,x);
 for(var i=0;i<list.length;i++){
  if(list[i].kind==="rest"){room+=list[i].length;continue;}
  var least=exports.nearest(0,Math.min(1/16,list[i].length/2));room+=Math.max(0,list[i].length-least);break;
 }
 return room;
};
exports.length=function(modules,Align,source,id,duration){
 var r=exports.read(modules,Align,source),x=r.find(id);if(!x||x.kind!=="note")fail("nothing");
 if(!ordinary(duration))fail("rhythm");
 if(Math.abs(duration-x.length)<EPS)return {source:source,ids:[id]};
 var part=split(modules,source,x),own=again(x,part,duration,duration>x.length),spaced=/\s/.test(part.space),edits=[];
 if(duration<x.length){
  var left=x.length-duration,quiet=silence(left,part.unit,!spaced||left<.25);
  var tight=left<.25-EPS&&x.length<.25-EPS;
  edits.push({start:part.start,end:part.end,value:own.value+(tight?"":" ")+quiet+part.space,notes:own.notes});
 }else{
  var need=duration-x.length,list=following(r,x),end=part.end,tail="",gap="",notes=own.notes;
  for(var i=0;i<list.length&&need>EPS;i++){
   var y=list[i],other=split(modules,source,y),between=source.slice(end,other.start);
   if(/\S/.test(between.replace(/\\\n|`/g,"")))fail("text");
   if(y.kind==="rest"){
    var used=Math.min(need,y.length),keep=y.length-used;need-=used;end=other.end;gap=other.space;
    if(other.before.trim())fail("symbol");
    if(keep>EPS)tail=" "+silence(keep,other.unit,false);
   }else{
    var rest=y.length-need;if(rest<1/64-EPS||!ordinary(rest))fail(rest>0?"rhythm":"room");
    // The next note begins later and ends where it did.
    if(other.before.replace(/["!(].*$/,"").trim())fail("symbol");
    var cut=again(y,other,rest,true),lead=(source.slice(part.end-part.space.length,part.end)+between)||"";
    var base=(own.value+tail+lead).length;tail+=lead+cut.value+other.space;
    notes=notes.concat(cut.notes.map(function(n){return Object.assign({},n,{at:n.at+base});}));need=0;end=other.end;gap="";
   }
  }
  if(need>EPS)fail("room");
  edits.push({start:part.start,end:end,value:own.value+tail+(end===part.end?part.space:gap),notes:notes});
 }
 var out=guard(modules,Align,source,settleKept(modules,source,edits));
 var at=x.event.notes.indexOf(x.item);
 return {source:out.source,ids:[out.places[0][at]]};
};
// Notes that are written again keep the accidental they had.
function settleKept(modules,source,edits){
 edits.forEach(function(e){e.notes.sort(function(a,b){return a.at-b.at;});});
 edits.forEach(function(e){var moved=0;e.notes.forEach(function(n){
  n.at-=moved;if(!n.text)return;var plain=modules.Model.name(n.d);
  // Plain first. The accidental returns only where the sound needs it, or
  // where it was written although the key has it already.
  e.value=e.value.slice(0,n.at)+plain+e.value.slice(n.at+n.text.length);moved+=n.text.length-plain.length;n.marked=false;
 });});
 return settle(modules,source,edits);
}
// Small rests beside each other become one, where one can stand: z3/4z/4 is z.
function join(modules,Align,source,touched){
 for(var round=0;round<8;round++){
  var r=exports.read(modules,Align,source),done=true;
  for(var i=0;i<r.items.length&&done;i++){var x=r.items[i];if(x.kind!=="rest"||!touched[x.voice+"/"+x.measure])continue;
   var run=[x].concat(following(r,x)),sum=0,best=0;
   for(var j=0;j<run.length&&run[j].kind==="rest";j++){sum+=run[j].length;if(j&&sum<=.5+EPS&&Math.abs(Math.log2(sum)%1)<EPS&&Math.abs(x.at/sum-Math.round(x.at/sum))<EPS)best=j;}
   if(!best)continue;var a,z,ok=true;
   try{a=split(modules,source,x);z=split(modules,source,run[best]);for(var k=1;k<=best;k++)if(split(modules,source,run[k]).before.trim())ok=false;}catch(e){ok=false;}
   if(!ok||a.core!=="z"||/[^z\d\/\s]/.test(source.slice(a.end,z.end)))continue;
   var length=run.slice(0,best+1).reduce(function(n,y){return n+y.length;},0);
   source=source.slice(0,a.start)+a.before+"z"+suffix(length/a.unit)+z.space+source.slice(z.end);done=false;
  }
  if(done)break;
 }
 return source;
}
// Notes become rests. In a chord only the chosen tones go.
exports.erase=function(modules,Align,source,ids){
 var r=exports.read(modules,Align,source),events={},order=[],focus=[];
 ids.forEach(function(id){var x=r.find(id);if(!x||x.kind!=="note")return;var k=x.event.start;if(!events[k]){events[k]={x:x,ids:[]};order.push(k);}events[k].ids.push(id);
  // The note that was tied to this one now ends or begins by itself.
  if(x.previous!==undefined){var p=r.find(x.previous);if(ids.indexOf(p.id)<0){var q=p.event.start;if(!events[q]){events[q]={x:p,ids:[],untie:true};order.push(q);}}}});
 if(!order.length)fail("nothing");
 var edits=order.map(function(k){
  var e=events[k],part=split(modules,source,e.x),left=e.x.event.notes.filter(function(n){return e.ids.indexOf(n.start)<0;});
  if(!left.length){
   // Chord symbols stay in their place. Ornaments go with the note.
   var signs=(part.before.match(/"(?:\\.|[^"\\])*"|\[[A-Za-z]:[^\]]*\]/g)||[]).join(""),open=(part.before.replace(/"(?:\\.|[^"\\])*"|![^!]*!/g,"").match(/\(/g)||[]).length,shut=(part.after.match(/\)/g)||[]).length;
   if(open!==shut)fail("slur");
   return {start:part.start,end:part.end,value:(/^\s*/.exec(part.before)[0])+signs+"z"+suffix(e.x.length/part.unit)+part.space,notes:[],focus:true};
  }
  var inner=left.map(function(n){return n.value;}),core=left.length>1?"["+inner.join("")+"]":inner[0],at=part.before.length+(left.length>1?1:0),notes=[];
  if(part.core[0]==="["&&/\d|\//.test(part.core))fail("text");
  left.forEach(function(n,i){notes.push({at:at,midi:n.midi,d:n.pitch.d,transpose:n.transpose,text:n.value});at+=inner[i].length;});
  return {start:part.start,end:part.end,value:part.before+core+suffix(e.x.length/part.unit)+(e.untie?part.after.replace(/-/g,""):part.after)+part.space,notes:notes};
 });
 var out=guard(modules,Align,source,settleKept(modules,source,edits)),touched={};
 order.forEach(function(k){var x=events[k].x;touched[x.voice+"/"+x.measure]=true;});
 out=guard(modules,Align,source,{source:join(modules,Align,out.source,touched)});var now=exports.read(modules,Align,out.source);
 // The rest that took the first note's place is chosen next.
 var first=r.find(ids[0]),same=now.items.filter(function(y){return y.voice===first.voice&&y.measure===first.measure&&y.at<=first.at+EPS&&y.at+y.length>first.at+EPS;})[0];
 return {source:out.source,ids:same?[same.id]:[]};
};
// Write a note in a rest, `after` whole notes into it.
exports.write=function(modules,Align,source,id,after,duration,midi){
 var Model=modules.Model,r=exports.read(modules,Align,source),x=r.find(id);if(!x||x.kind!=="rest")fail("nothing");
 var part=split(modules,source,x),left=x.length-after-duration;
 if(after<-EPS||left<-EPS)fail("room");if(!ordinary(duration))fail("rhythm");
 var item={transpose:x.event.transpose,key:x.event.key},to=spell(Model,item,midi);
 var lead=after>EPS?silence(after,part.unit,false)+" ":"",at=(part.before+lead).length;
 var value=part.before+lead+Model.name(to.d)+suffix(duration/part.unit)+(left>EPS?" "+silence(left,part.unit,false):"")+part.space;
 var out=guard(modules,Align,source,settle(modules,source,[{start:part.start,end:part.end,value:value,notes:[{at:at,midi:midi,d:to.d,transpose:x.event.transpose}]}]));
 return {source:out.source,ids:[out.places[0][0]]};
};
// Bends belong to a note's place. After a change they get the new names.
// kept holds bends whose note is gone, in case it comes back with Undo.
exports.carry=function(bends,before,after,kept){
 var place=function(n){return n.measure+"/"+Math.round(n.at*1e4)+"/"+(n.part||0);},now={},out={};
 after.forEach(function(n){now[place(n)]=now[place(n)]||n.key;});
 var old={};before.forEach(function(n){old[n.key]=place(n);});
 Object.keys(bends).forEach(function(k){var p=old[k];if(p===undefined){out[k]=bends[k];return;}if(now[p])out[now[p]]=bends[k];else kept[p]=bends[k];});
 Object.keys(kept).forEach(function(p){if(now[p]&&!out[now[p]]){out[now[p]]=kept[p];delete kept[p];}});
 return out;
};
})();
