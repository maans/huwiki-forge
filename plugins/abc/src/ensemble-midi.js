/*\
title: $:/plugins/huwiki/abc/ensemble-midi.js
type: application/javascript
module-type: library
\*/
'use strict';
const E=require('$:/plugins/huwiki/abc/ensemble-engine.js'),S=require('$:/plugins/huwiki/abc/ensemble-swing.js'),Mix=require('$:/plugins/huwiki/abc/accompaniment.js');
// Browser equivalent of the master MIDI writer: separate instrument routes,
// including a second MIDI port, and continuous CC11 dynamics for held notes.
exports.build=function(ABC,score,ids,config){
 const text=s=>[...new TextEncoder().encode(s)],u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255],vlq=n=>{let a=[n&127];while(n>>>=7)a.unshift(n&127|128);return a;},meta=(type,data)=>[255,type,...vlq(data.length),...data];
 const chunk=events=>{events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let data=[],prev=0;for(const [tick,order,event] of events){data.push(...vlq(tick-prev),...event);prev=tick;}data.push(0,255,47,0);return [...text('MTrk'),...u32(data.length),...data];};
 const tempo=Math.round(60000000/score.tempo),tracks=[chunk([[0,0,meta(81,u32(tempo).slice(1))],[0,0,meta(88,[4,2,24,8])]])];
 const parts=E.select(score,ids),channels=[0,1,2,3,4,5,6,7,8,10,11,12,13,14,15];let melodic=0;
 parts.forEach((part,index)=>{
  const percussion=part.program===128,port=percussion?0:Math.floor(melodic/15),ch=percussion?9:channels[melodic++%15];
  const events=[[0,0,meta(33,[port])],[0,0,meta(3,text(part.name))],[0,1,[192|ch,percussion?0:part.program]],[0,1,[176|ch,7,part.id==='GTR'?64:127]]];
  const points=E.dynamics(part,score.tempo),expression=(time,value)=>events.push([Math.round(time*score.tempo/60*480),0,[176|ch,11,Math.max(0,Math.min(127,Math.round(value/1.2*127)))]]);
  points.forEach((point,i)=>{if(i&&point.kind==='linear'){const prev=points[i-1],steps=Math.max(1,Math.round((point.time-prev.time)*20));for(let k=1;k<steps;k++)expression(prev.time+(point.time-prev.time)*k/steps,prev.value+(point.value-prev.value)*k/steps);}expression(point.time,point.value);});
  const source=E.generate(score,{selection:part.id,mode:'concert',from:1,to:68}).replace(/!(?:slide|mordent|trem3|glissando\(|glissando\))!/g,'').replace(/!(?:ppp|pp|p|mp|mf|f|ff|fff|<\(|<\)|>\(|>\))!/g,'');
  const tune=ABC.parseOnly(source)[0],seq=S.arrange(score,part,tune.setUpAudio({chordsOff:true}),1,68),v=config.voiceSettings[index]||{volume:100,mode:'normal'};
  for(const event of seq.tracks.flat())if(event.cmd==='note'){
   let gain=Mix.channelGain('voice:'+index,config);
   if(event.huwabcGenerated){const key=part.id==='DR'?'drumVolume':'chordVolume',mode=config.backingModes[part.id==='DR'?'drums':'chords'];gain=!config.enabled||v.mode==='mute'||mode==='mute'||Mix.activeSolo(config)&&v.mode!=='solo'&&mode!=='solo'?0:v.volume/100*config[key]/100;}
   if(!gain)continue;const velocity=Math.max(1,Math.min(127,Math.round(Math.min(100,event.volume)*gain))),start=Math.round(event.start*1920),end=Math.round((event.start+event.duration)*1920);
   events.push([start,2,[144|ch,event.pitch,velocity]],[Math.max(start+1,end),1,[128|ch,event.pitch,0]]);
  }
  events.push([68*1920,3,meta(1,text('End of 68-bar source'))]);tracks.push(chunk(events));
 });
 return new Uint8Array([...text('MThd'),0,0,0,6,0,1,tracks.length>>>8,tracks.length&255,1,224,...tracks.flat()]);
};
