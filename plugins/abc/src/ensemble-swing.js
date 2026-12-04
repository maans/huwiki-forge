/*\
title: $:/plugins/huwiki/abc/ensemble-swing.js
type: application/javascript
module-type: library
\*/
(function(){const V=require('$:/plugins/huwiki/abc/swing-voicings.js'),J=require('$:/plugins/huwiki/abc/jazz-engine.js');
// Adapter only: harmonic voicings, guitar gates, piano motifs and drum grammar
// are reused without modifications from the user's existing ABC Musik style.
const EPS=1e-6,cachePlans=new WeakMap();
function isRegular(m){return m.events.length===4&&m.events.every((e,i)=>e.kind==='slash'&&Math.abs(e.beat-i)<EPS&&Math.abs(e.duration-1)<EPS&&!e.tie);}
function windowAt(part,time){const m=part.measures[Math.floor(time+EPS)];if(!m)return null;return m.events.find(e=>e.kind==='slash'&&time>=m.number-1+e.beat/4-EPS&&time<m.number-1+(e.beat+e.duration)/4-EPS);}
function makePlan(score){
 if(cachePlans.has(score))return cachePlans.get(score);
 const byId=Object.fromEntries(score.parts.map(p=>[p.id,p])),g=byId.GTR,p=byId.PNO,d=byId.DR;
 const bars=p.measures.map((m,i)=>({index:i,sourceBar:i,start:i,end:i+1,duration:1,meter:{num:4,den:4}}));
 const chords=g.measures.flatMap(m=>m.chords.map(c=>({name:c.name,start:m.number-1+c.beat/4})));
 const plan=V.plan(chords,{bars,transpose:0});
 const unknown=chords.filter(c=>V.chord(c.name)===undefined);if(unknown.length)throw Error('Ukendt becifring: '+unknown.map(c=>c.name).join(', '));
 const analysis={bars:68,playedBars:bars,chords,sections:[{id:'Intro',start:0,end:4,index:0},{id:'A',start:4,end:20,index:1},{id:'B',start:20,end:36,index:2},{id:'C',start:36,end:52,index:3},{id:'D',start:52,end:68,index:4}]};
 const config={swing:true,tempo:score.tempo,variation:55,seed:37,feel:'four',chordInstrument:p.program,drumVolume:48};
 const seed='San Francisco | original 68 bars | existing Jazz Swing';
 const event=(start,duration,instrument,volume=64)=>({cmd:'note',start,duration,pitch:60,instrument,volume,gap:0});
 const seeds=chords.map(c=>event(c.start,.25,p.program));
 const guitarSeeds=g.measures.flatMap(m=>m.events.filter(e=>e.kind==='slash').map(e=>event(m.number-1+e.beat/4,e.duration/4,g.program)));
 const guitar=V.voice(guitarSeeds,plan,{guitar:true,pulse:t=>isRegular(g.measures[Math.floor(t+EPS)])});
 // The existing voicing function retains unknown/no-harmony notes. Here there
 // is no invented C chord for the unharmonized piano intro: keep it silent.
 const freePiano=J.comp(seeds,{num:4,den:4},analysis,config,'swing',seed).filter(e=>isRegular(p.measures[Math.floor(e.start+EPS)])&&isRegular(g.measures[Math.floor(e.start+EPS)]));
 const specialPiano=p.measures.filter(m=>!isRegular(m)||!isRegular(g.measures[m.number-1])).flatMap(m=>m.events.filter(e=>e.kind==='slash').map(e=>Object.assign(event(m.number-1+e.beat/4,e.duration/4,p.program),{huwabcWrittenRhythm:true})));
 let piano=V.voice(freePiano.concat(specialPiano).filter(e=>chords.length&&e.start>=chords[0].start-EPS),plan,{guitar:false});
 piano=piano.filter(e=>{
  // Match the existing accompaniment's light swing offset for free comping;
  // explicitly written figures retain their original timing and durations.
  if(!e.huwabcWrittenRhythm){if(Math.abs((e.start*8)%2-1)<.010)e.start+=.038;
   const next=chords.find(c=>c.start>Math.max(e.start,e.huwabcHarmonyStart??e.start)+EPS);e.duration=Math.min(e.duration,Math.floor(e.start)+1-e.start,next?next.start-e.start:Infinity);}
  return e.duration>EPS&&windowAt(p,e.start);
 });
 let drums=J.swingDrums({num:4,den:4},analysis,config,seed).filter(e=>windowAt(d,e.start));
 drums=drums.map(e=>{const m=d.measures[Math.floor(e.start+EPS)],w=windowAt(d,e.start);return {...e,duration:Math.min(e.duration,m.number-1+(w.beat+w.duration)/4-e.start),gap:0};});
 const result={notes:{GTR:guitar,PNO:piano,DR:drums},plan,analysis,config,specialPianoBars:p.measures.filter(m=>!isRegular(m)||!isRegular(g.measures[m.number-1])).map(m=>m.number)};
 cachePlans.set(score,result);return result;
}
function arrange(score,part,base,from=1,to=68){
 const out={...base,tracks:base.tracks.map(t=>t.map(e=>({...e})))},offset=from-1,end=to;
 // Never generate, swing, replace or double the bass. Wind notes also pass unchanged.
 if(!['GTR','PNO','DR'].includes(part.id))return out;
 const generated=makePlan(score).notes[part.id];
 const track=out.tracks[0];
 if(part.id==='GTR')for(let i=track.length-1;i>=0;i--)if(track[i].cmd==='note'&&track[i].start+offset>=65&&track[i].start+offset<67)track.splice(i,1);
 for(const e of generated){if(e.start<offset-EPS||e.start>=end-EPS)continue;track.push({...e,start:Math.max(0,e.start-offset),duration:Math.min(e.duration,end-e.start),huwabcGenerated:true});}
 out.tracks[0]=track.sort((a,b)=>(a.start??-1)-(b.start??-1)||(a.pitch||0)-(b.pitch||0));return out;
}
Object.assign(exports,{makePlan,arrange,isRegular,voicings:V,jazz:J,gain:part=>part.id==='GTR'?.5:1});
})();