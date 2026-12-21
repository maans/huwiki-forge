/*\
title: $:/plugins/huwiki/abc/drone-samples.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// External assets keep all wiki files small; these are processed recordings,
// not synthesized MIDI voices. Credits and loop measurements accompany them.
var ROOT='https://raw.githubusercontent.com/maans/huwiki-forge/main/assets/music/drones/';
var FONT='https://paulrosen.github.io/midi-js-soundfonts/abcjs/';
var recordings=[
 {mode:'sa-pa',root:1,saHz:138.5,file:'tanpura-pa-cs.flac'},
 {mode:'sa-pa',root:4,saHz:162.1,file:'tanpura-pa-e.flac'},
 {mode:'sa-pa',root:11,saHz:121.0,file:'tanpura-pa-b.flac'},
 {mode:'sa-ma',root:1,saHz:138.5,file:'tanpura-ma-cs.flac',revision:'speech-free-2'}
];
var notes=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
function hz(midi){return 440*Math.pow(2,(midi-69)/12);}
function nearestShift(root,anchor){return ((root-anchor+18)%12)-6;}
function recordingFor(root,mode){
 var matches=recordings.filter(function(r){return r.mode===mode;});
 if(!matches.length)return null;
 var r=matches.reduce(function(a,b){return Math.abs(nearestShift(root,b.root))<Math.abs(nearestShift(root,a.root))?b:a;});
 var origMidi=Math.round(69+12*Math.log2(r.saHz/440));
 return {url:ROOT+r.file+(r.revision?'?v='+encodeURIComponent(r.revision):''),rate:hz(origMidi+nearestShift(root,r.root))/r.saHz,recording:r};
}
function pitches(root,mode){
 var sa=48+root;
 return [mode==='sa-pa'?sa+7:mode==='sa-ma'?sa+5:sa,sa,sa,sa-12];
}
function noteName(midi){return notes[midi%12]+(Math.floor(midi/12)-1);}
function bankURL(instrument,midi){return FONT+instrument+'-mp3/'+noteName(midi)+'.mp3';}
// Limit the decoded LRU cache: a long stereo recording may occupy several MB.
var cache=new Map(),cacheBytes=0,limit=40*1024*1024;
function bytes(buffer){return buffer.length*buffer.numberOfChannels*4;}
function remember(key,buffer){
 if(cache.has(key))return;
 var size=bytes(buffer);if(size>limit)return;
 while(cache.size&&cacheBytes+size>limit){var oldest=cache.keys().next().value;cacheBytes-=bytes(cache.get(oldest));cache.delete(oldest);}
 cache.set(key,buffer);cacheBytes+=size;
}
function decode(ctx,data){return new Promise(function(resolve,reject){var task=ctx.decodeAudioData(data,resolve,reject);if(task&&task.catch)task.catch(reject);});}
function cancelled(signal){if(signal&&signal.aborted){var error=new Error('Drone cancelled');error.name='AbortError';throw error;}}
async function load(ctx,url,signal){
 cancelled(signal);if(cache.has(url)){var old=cache.get(url);cache.delete(url);cache.set(url,old);return old;}
 var res=await fetch(url,{mode:'cors',credentials:'omit',signal:signal});
 if(!res.ok)throw Error('Drone sample HTTP '+res.status);
 var buffer=await decode(ctx,await res.arrayBuffer());cancelled(signal);
 if(!buffer||!buffer.length||!buffer.numberOfChannels)throw Error('Empty drone sample');
 remember(url,buffer);return buffer;
}
// Build a periodic string bed from the same existing ABCJS instrument bank
// as the Samples engine. Each four-string cycle has a slightly different
// tempo and emphasis. Every pluck's decay is mixed across the circular seam;
// that preserves the overlapping jawari-like resonance at the loop point.
async function layered(ctx,root,mode,signal){
 var sampleRate=ctx.sampleRate,key='layered:'+root+'|'+mode+'|'+sampleRate;
 if(cache.has(key)){var saved=cache.get(key);cache.delete(key);cache.set(key,saved);return saved;}
 var ps=pitches(root,mode),unique=Array.from(new Set(ps)),instruments=['sitar','acoustic_guitar_steel'];
 var list=await Promise.all(instruments.map(function(instrument){return Promise.all(unique.map(function(pitch){return load(ctx,bankURL(instrument,pitch),signal);}));}));
 cancelled(signal);
 var duration=19.2,total=Math.round(sampleRate*duration),out=ctx.createBuffer(2,total,sampleRate),channels=[out.getChannelData(0),out.getChannelData(1)];
 var cycles=[0,4.76,9.65,14.37],offsets=[0,1.08,2.13,3.32],levels=[.78,.93,.87,1.02],pans=[-.18,.16,-.08,.04];
 function add(buffer,when,level,pan,rate){
  var source=buffer.getChannelData(0),right=buffer.getChannelData(Math.min(1,buffer.numberOfChannels-1));
  var peak=0;for(var k=0;k<source.length;k+=4)peak=Math.max(peak,Math.abs(source[k]),Math.abs(right[k]));
  if(peak<.00001)return;
  var seconds=Math.min(5.8,buffer.duration/rate),length=Math.floor(seconds*sampleRate),offset=Math.round(when*sampleRate),ratio=buffer.sampleRate*rate/sampleRate;
  var volume=level/Math.max(.05,peak),panL=Math.cos((pan+1)*Math.PI/4),panR=Math.sin((pan+1)*Math.PI/4);
  for(var i=0;i<length;i++){
   var index=i*ratio,base=Math.floor(index),frac=index-base;if(base+1>=source.length)break;
   var t=i/sampleRate,attack=Math.min(1,t/.008),release=Math.min(1,(seconds-t)/.8),envelope=attack*release*volume;
   var left=source[base]*(1-frac)+source[base+1]*frac,r=right[base]*(1-frac)+right[base+1]*frac,where=(offset+i)%total;
   channels[0][where]+=left*envelope*panL;channels[1][where]+=r*envelope*panR;
  }
 }
 cycles.forEach(function(start,cycle){ps.forEach(function(pitch,i){
  var when=start+offsets[i]+(i===0?0:Math.sin(cycle*1.7+i)*.04),level=levels[i]*(1+.045*Math.sin(cycle+i*2)),index=unique.indexOf(pitch);
  add(list[0][index],when,level,pans[i],1);
  add(list[1][index],when+.018,level*.16,-pans[i]*.7,1);
 });});
 var peak=0,energy=0;channels.forEach(function(c){for(var i=0;i<c.length;i++){peak=Math.max(peak,Math.abs(c[i]));energy+=c[i]*c[i];}});
 var rms=Math.sqrt(energy/(total*2));if(!rms)throw Error('Empty layered drone');
 var gain=Math.min(.82/peak,Math.pow(10,-19/20)/rms);
 channels.forEach(function(c){for(var i=0;i<c.length;i++)c[i]*=gain;});
 cancelled(signal);remember(key,out);return out;
}
async function prepare(ctx,root,mode,timbre,signal){
 var record=timbre==='tanpura-recorded'&&recordingFor(root,mode);
 if(record)return {buffer:await load(ctx,record.url,signal),rate:record.rate,kind:'recording'};
 return {buffer:await layered(ctx,root,mode,signal),rate:1,kind:'layered'};
}
function play(ctx,data,output){
 var source=ctx.createBufferSource(),fade=ctx.createGain(),at=ctx.currentTime;
 source.buffer=data.buffer;source.playbackRate.value=data.rate;source.loop=true;source.loopStart=0;source.loopEnd=data.buffer.duration;
 fade.gain.setValueAtTime(0,at);fade.gain.linearRampToValueAtTime(1,at+.18);
 source.connect(fade);fade.connect(output);source.onended=function(){try{source.disconnect();fade.disconnect();}catch(_ignore){}};
 source.start(at);return source;
}
exports.recordingFor=recordingFor;exports.pitches=pitches;exports.bankURL=bankURL;exports.prepare=prepare;exports.play=play;exports.layered=layered;
})();
