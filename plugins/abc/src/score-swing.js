/*\
title: $:/plugins/huwiki/abc/score-swing.js
type: application/javascript
module-type: library
\*/
'use strict';
const Groups=require('$:/plugins/huwiki/abc/staff-groups.js');
const Repeats=require('$:/plugins/huwiki/abc/repeat-plan.js');
const V=require('$:/plugins/huwiki/abc/swing-voicings.js');
const Jazz=require('$:/plugins/huwiki/abc/jazz-engine.js');
const EPS=.00002;
const key=time=>Math.round(time/EPS);
function program(track){const event=track.find(e=>e.cmd==='program');return event&&Number(event.instrument);}
function role(program){
 if(program>=32&&program<=39)return 'bass';
 if(program>=24&&program<=31)return 'guitar';
 if(program>=0&&program<=7)return 'piano';
}
function times(e){return [].concat(e.currentTrackWholeNotes).filter(Number.isFinite);}
function collect(indices,voices,tracks){
 const slashes=new Map(),marks=new Map(),written=[];
 for(const i of indices){
  for(const n of tracks[i])if(n.cmd==='note'&&n.volume>0&&n.duration>0)written.push({start:n.start,end:n.start+n.duration});
  let tuplet=1;
  for(const m of voices[i].measures){
   let pending=[];
   for(const e of m.events){
    const annotations=(e.chord||[]).filter(c=>!c.position||c.position==='default');
    if(e.el_type==='bar'){pending.push(...annotations);continue;}
    if(e.el_type!=='note')continue;
    if(e.startTriplet)tuplet=e.tripletMultiplier||1;
    const length=e.duration*tuplet,marksHere=pending.concat(annotations);
    pending=[];
    for(const start of times(e)){
     const tick=key(start);
     if(marksHere.length&&!marks.has(tick))marks.set(tick,{start,name:marksHere[0].name});
     // The importer writes muted slash heads as styled rests. Sounding slash
     // and cross heads have pitches and stay in the original part.
     if(e.style==='rhythm'&&e.rest&&length>0&&!slashes.has(tick))slashes.set(tick,{start,end:start+length,duration:length,index:i});
    }
    if(e.endTriplet)tuplet=1;
   }
  }
 }
 const hits=Array.from(slashes.values()).sort((a,b)=>a.start-b.start);
 // Both hands/layers of one instrument share a single comp. Honor tied
 // notes across a barline and clip an accompaniment release before the next attack.
 for(const hit of hits){
  for(const n of written){
   if(n.start<hit.end-EPS&&n.end>hit.start+EPS)hit.end=Math.min(hit.end,Math.max(hit.start,n.start));
  }
 }
 return {marks,hits:hits.filter(h=>h.end>h.start+EPS),indices,role:role(program(tracks[indices[0]]))};
}
function lastAt(items,time){
 let lo=0,hi=items.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(items[mid].start<=time+EPS)lo=mid+1;else hi=mid;}
 return items[lo-1];
}
function harmonies(part,groups){
 // Rhythm desks can carry a complete concert chart while a soloist has
 // only a few symbols. The instrument's own markings have first priority.
 const order=[part,...groups.filter(g=>g!==part&&g.role)];
 if(!order.some(g=>g.marks.size))order.push(...groups.filter(g=>!g.role));
 const marks=new Map();
 for(const group of order)for(const [tick,mark] of group.marks)if(!marks.has(tick))marks.set(tick,mark);
 return [...marks.values()].sort((a,b)=>a.start-b.start);
}
function seed(start,duration,pitch,instrument,volume){return {cmd:'note',start,duration,pitch,instrument,volume,gap:0};}
function arrange(tune,sequence,source,timeline,analysis,config){
 const voices=Repeats.collect(tune).voices,model=Groups.parse(source),ids=Groups.voiceOrder(source);
 const units=model.units.length?model.units.map(unit=>unit.voices.map(id=>ids.indexOf(id))):voices.map((_,i)=>[i]);
 const groups=units.filter(indices=>indices.every(i=>voices[i]&&sequence.tracks[i])).map(indices=>collect(indices,voices,sequence.tracks));
 const result=[];
 for(const part of groups){
  if(!part.role||!part.hits.length)continue;
  const changes=harmonies(part,groups),bars=timeline.bars,form=Object.assign({},analysis,{playedBars:bars,chords:changes});
  const instrument=program(sequence.tracks[part.indices[0]]),groove=Object.assign({},config,{swing:true,feel:'four',tempo:sequence.tempo,chordInstrument:instrument});
  const plan=V.plan(changes,{bars});
  const seeds=plan.filter(m=>m.harmony&&m.voicing).map(m=>seed(m.start,.25,36+m.harmony.root,instrument,part.role==='bass'?90:74));
  if(!seeds.length)continue;
  const valid=time=>{const mark=lastAt(plan,time);return mark&&mark.voicing&&mark.harmony;};
  const allowed=time=>{const hit=lastAt(part.hits,time);return hit&&time<hit.end-EPS?hit:null;};
  let notes=[];
  if(part.role==='bass'){
   const walking=Jazz.walk(seeds,{num:4,den:4},form,groove);
   // Regular time slashes walk on the beat. Offbeat written hits instead
   // attack at their own onset. Longer slashes can hold several walking beats.
   for(const hit of part.hits){
    const beats=walking.filter(n=>n.start>=hit.start-EPS&&n.start<hit.end-EPS);
    if(!beats.length||beats[0].start>hit.start+EPS){const h=valid(hit.start);if(h)beats.unshift(seed(hit.start,hit.end-hit.start,36+h.bass,instrument,84));}
    for(let j=0;j<beats.length;j++){const n=beats[j],h=valid(n.start);if(!h)continue;
     const bar=lastAt(bars,n.start),mark=lastAt(plan,n.start);
     const inversion=h.bass!==h.root&&(Math.abs(n.start-mark.start)<EPS||bar&&Math.abs(n.start-bar.start)<EPS);
     notes.push(Object.assign({},n,{pitch:inversion?36+h.bass:n.pitch,duration:Math.min(n.duration,(beats[j+1]?.start??hit.end)-n.start)}));
    }
   }
  }else{
   const regular=new Set(bars.filter(b=>Math.abs(b.duration-1)<EPS&&[0,.25,.5,.75].every(offset=>{
    const hit=allowed(b.start+offset);return hit&&Math.abs(hit.start-b.start-offset)<EPS&&Math.abs(hit.end-hit.start-.25)<EPS;
   })));
   const guitar=part.role==='guitar',input=[];
   for(const hit of part.hits){
    const b=lastAt(bars,hit.start);
    if((guitar||!regular.has(b))&&valid(hit.start))input.push(seed(hit.start,hit.end-hit.start,60,instrument,guitar?87:72));
   }
   if(!guitar){
    const free=Jazz.comp(seeds,{num:4,den:4},form,groove,'swing',tune.metaText?.title||'');
    for(const n of free){
     const onset=n.huwabcHarmonyStart??n.start,b=lastAt(bars,onset);
     if(!regular.has(b)||!valid(onset))continue;
     // ABCJS leaves simultaneous pitches together on the straight grid.
     // Swing the generated piano chord as a unit, keeping written hits exact.
     const beat=(onset-b.start+Math.max(0,1-b.duration))*4;
     const offbeat=Math.abs(beat-Math.floor(beat)-.5)<EPS;
     const start=onset+(offbeat?(config.swingPercent-50)/400:0);
     const hit=allowed(onset);
     if(hit&&start<hit.end-EPS)input.push(Object.assign({},n,{start,duration:Math.min(n.duration,hit.end-start)}));
    }
   }
   notes=V.voice(input,plan,{guitar,pulse:t=>regular.has(lastAt(bars,t))});
  }
  const layers=new Map();
  for(const n of notes){
   const hit=allowed(n.start);if(!hit||n.duration<=EPS)continue;
   if(!layers.has(hit.index))layers.set(hit.index,[]);
   layers.get(hit.index).push(Object.assign({},n,{huwabcGenerated:true,duration:Math.min(n.duration,hit.end-n.start)}));
  }
  for(const [index,events] of layers)result.push({index,bus:part.role==='bass'?'bass':'chords',events});
 }
 return result;
}
// Keep the conductor's chord changes and part marks when a musician selects
// one instrument, including a staff that has no printed chord symbols.
let previous;
exports.forSelection=function(ABC,source,score,config,build){
 const settings=JSON.stringify([config.form,config.seed,config.variation,config.repeatCounts,config.swingPercent]);
 if(!previous||previous.ABC!==ABC||previous.score!==score||previous.settings!==settings){
  previous={ABC,score,settings,ids:Groups.voiceOrder(score),layers:build()};
 }
 if(source===score)return previous.layers;
 const selected=Groups.voiceOrder(source);
 return previous.layers.flatMap(layer=>{
  const index=selected.indexOf(previous.ids[layer.index]);
  return index<0?[]:[Object.assign({},layer,{index})];
 });
};
exports.arrange=arrange;
