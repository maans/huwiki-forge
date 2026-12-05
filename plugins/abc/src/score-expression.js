/*\
title: $:/plugins/huwiki/abc/score-expression.js
type: application/javascript
module-type: library
\*/
'use strict';
const Groups=require('$:/plugins/huwiki/abc/staff-groups.js');
const Repeats=require('$:/plugins/huwiki/abc/repeat-plan.js');
const levels={pppp:10,ppp:16,pp:33,p:49,mp:64,mf:80,f:96,ff:112,fff:120,ffff:127};
const tick=t=>Math.round(t*100000);
function expression(event){
 const marks=(event.decoration||[]).filter(d=>levels[d]||/^(?:crescendo|diminuendo)[()]$/.test(d));
 if((event.chord||[]).some(c=>c.position==='below'&&c.name==='fp'))marks.push('fp');
 return marks;
}
function lastPoint(points,time){
 let left=0,right=points.length;
 while(left<right){const mid=(left+right)>>1;if(points[mid].time<=time)left=mid+1;else right=mid;}
 return left-1;
}
function valueAt(points,time){
 const i=lastPoint(points,time),a=points[i],b=points[i+1];
 if(!a)return 1;
 if(!b||!b.ramp)return a.value;
 return a.value+(b.value-a.value)*(time-a.time)/(b.time-a.time);
}
// Each instrument has one expression curve, independent of its player's volume fader.
// A ramp describes arrival at a point; ordinary printed dynamics take effect instantly.
function pointsFor(group){
 if(!group.size)return [];
 const positions=[...group].sort((a,b)=>a[0]-b[0]);
 const points=[{time:0,value:1,ramp:false}];let level=levels.mf,wedge=0;
 function set(time,value,ramp=false,anchor){
  const previous=points.at(-1);
  if(previous.time===time&&previous.value===value/levels.mf)return;
  const point={time,value:value/levels.mf,ramp};
  if(anchor!==undefined)point.anchor=anchor;
  points.push(point);level=value;
 }
 for(let i=0;i<positions.length;i++){
  const [key,marks]=positions[i],time=key/100000,dynamic=marks.find(m=>levels[m]),fp=marks.includes('fp');
  if(wedge&&marks.some(m=>m==='crescendo)'||m==='diminuendo)')){
   const next=positions[i+1];
   const following=next&&next[0]-key<=25000&&next[1].find(m=>levels[m]);
   const target=fp?levels.f:levels[dynamic||following];
   set(time,target&&Math.sign(target-level)===wedge?target:Math.min(127,Math.max(10,level+wedge*16)),true);
   wedge=0;
  }
  if(dynamic||fp)set(time,fp?levels.f:levels[dynamic]);
  if(fp){
   // A short attack followed by piano; the gain envelope also follows held and tied notes.
   const next=positions[i+1],release=time+Math.min(.045,next?(next[0]/100000-time)*.5:.045);
   set(release,levels.p,true,time);
  }
  const start=marks.find(m=>m==='crescendo('||m==='diminuendo(');
  if(start){const when=Math.max(time,points.at(-1).time);set(when,level);wedge=start==='crescendo('?1:-1;}
 }
 return points;
}
function compile(tune,source){
 const voices=Repeats.collect(tune).voices,ids=Groups.voiceOrder(source),byVoice=[];
 const units=Groups.parse(source).units;
 const groups=units.length?units.map(unit=>unit.voices.map(id=>ids.indexOf(id))):voices.map((_,i)=>[i]);
 for(const group of groups){
  const changes=new Map();
  for(const index of group){
   const articulations=new Map(),pitched=new Set();byVoice[index]={articulations,pitched};
   for(const m of voices[index]?.measures||[])for(const e of m.events){
    if(e.el_type!=='note')continue;
    const marks=expression(e);
    const attacks=(e.decoration||[]).filter(d=>['accent','marcato','tenuto','staccato','sfz'].includes(d));
    for(const pos of [].concat(e.currentTrackWholeNotes).filter(Number.isFinite)){
     const time=tick(pos);
     if(e.pitches?.length)pitched.add(time);
     if(marks.length)changes.set(time,[...new Set([...(changes.get(time)||[]),...marks])]);
     if(attacks.length)articulations.set(time,attacks);
    }
   }
  }
  const points=pointsFor(changes);
  for(const index of group)byVoice[index].points=points;
 }
 return byVoice;
}
function apply(track,plan,generated){
 if(!plan||(!plan.points.length&&!plan.articulations.size))return;
 for(const note of track){
  if(note.cmd!=='note')continue;
  // ABCJS may suppress pitched notes after a repeated wedge. The imported
  // expression curve is authoritative; only restore attacks present in the notation.
  if(!(note.volume>0)&&(generated||!plan.pitched.has(tick(note.start))))continue;
  const art=plan.articulations.get(tick(note.start))||[];
  const accent=art.includes('sfz')?1.5:art.includes('accent')?1.28:art.includes('marcato')?1.2:1;
  const dry=Math.max(1,Math.min(127,Math.round((generated?note.volume:levels.mf)*accent)));
  note.huwabcDryVelocity=dry;
  note.volume=Math.max(1,Math.min(127,Math.round(dry*valueAt(plan.points,note.start))));
  if(art.includes('staccato'))note.gap=note.duration*.5;
  else if(art.includes('tenuto'))note.gap=0;
  else if(art.includes('marcato'))note.gap=note.duration*.33;
 }
}
function schedule(param,points,secondsPerWhole,contextTime,offsetSeconds){
 if(!points||!points.length||!(secondsPerWhole>0))return;
 const offset=offsetSeconds/secondsPerWhole;
 param.setValueAtTime(valueAt(points,offset),contextTime);
 for(const p of points.slice(lastPoint(points,offset)+1)){
  const time=contextTime+p.time*secondsPerWhole-offsetSeconds;
  if(p.ramp)param.linearRampToValueAtTime(p.value,time);
  else param.setValueAtTime(p.value,time);
 }
}
exports.compile=compile;exports.apply=apply;exports.schedule=schedule;exports.valueAt=valueAt;
