/*\
title: $:/plugins/huwiki/abc/live-sample-mixer.js
type: application/javascript
module-type: library
\*/
'use strict';
const Accompaniment = require('$:/plugins/huwiki/abc/accompaniment.js');
const Slides = require('$:/plugins/huwiki/abc/audio-sequence.js');
const Own = require('$:/plugins/huwiki/abc/percussion-sounds.js');
const DEFAULT_FONT = 'https://paulrosen.github.io/midi-js-soundfonts/abcjs/';
const offsets = {bright_acoustic_piano:20,honkytonk_piano:20,electric_piano_1:30,electric_piano_2:30,harpsichord:40,clavinet:20,celesta:20,glockenspiel:40,vibraphone:30,marimba:35,xylophone:30,tubular_bells:35,dulcimer:30,drawbar_organ:20,percussive_organ:25,rock_organ:20,church_organ:40,reed_organ:40,accordion:40,harmonica:40,acoustic_guitar_nylon:20,acoustic_guitar_steel:30,electric_guitar_jazz:25,electric_guitar_clean:15,electric_guitar_muted:35,overdriven_guitar:25,distortion_guitar:20,guitar_harmonics:30,electric_bass_finger:15,electric_bass_pick:30,fretless_bass:40,violin:105,viola:50,cello:40,contrabass:60,trumpet:10,trombone:90,alto_sax:20,tenor_sax:20,clarinet:20,flute:50,banjo:50,woodblock:20};
function abortError(){const e=new Error('Afspilningen er annulleret.');e.name='AbortError';return e;}
function check(cancelled){if(cancelled&&cancelled())throw abortError();}
function decode(ctx,bytes){return new Promise((resolve,reject)=>{const task=ctx.decodeAudioData(bytes,resolve,reject);if(task&&task.catch)task.catch(reject);});}
exports.create = async function(ABC,getConfig,meta,notes,options){
 options=options||{};
 notes=Slides.collapseGlides(notes);
 const ctx=ABC.synth.activeAudioContext(), cancelled=options.cancelled;
 const configOptions=meta.initParams.options||{};
 const font=String(configOptions.soundFontUrl||options.soundFontUrl||DEFAULT_FONT).replace(/\/?$/,'/');
 const multiplier=Number.isFinite(configOptions.soundFontVolumeMultiplier)?configOptions.soundFontVolumeMultiplier:font===DEFAULT_FONT?.4:/\/(?:FluidR3_GM|MusyngKite)\/$/.test(font)?3:1;
 const programOffsets=configOptions.programOffsets||(font===DEFAULT_FONT?offsets:{});
 const fade=Math.max(.005,Number.isFinite(Number(configOptions.fadeLength))?Number(configOptions.fadeLength)/1000:.2);
 const noteEnd=Number(configOptions.noteEnd||0)/1000;
 const musicalDuration=meta.sequence.totalDuration*meta.secondsPerWhole;
 const parts=[...new Set(notes.map(note=>note.part))];
 const samples=new Map(), locations=new Map(), events=[];
 for(const note of notes){
  // Cajon and egg shaker are made here, and need no network.
  if(note.sound&&Own.has(note.sound)){
   const key='own/'+note.sound;if(!samples.has(key))samples.set(key,Own.buffer(ctx,note.sound,.42/multiplier));
   events.push({note,key,instrument:'percussion',own:true});continue;
  }
  const instrument=ABC.synth.instrumentIndexToName[note.program], name=ABC.synth.pitchToNoteName[note.pitch];
  if(!instrument||!name)throw Error('Sample mangler for MIDI '+note.program+'/'+note.pitch);
  const key=instrument+'/'+name;
  locations.set(key,font+instrument+'-mp3/'+name+'.mp3');
  events.push({note,key,instrument});
 }
 const queue=[...locations], limit=Number(options.maxSampleBytes)||160*1024*1024;
 let decodedBytes=0,loaded=0,failed=null;
 const controller=typeof AbortController==='function'?new AbortController():null;
 const poll=setInterval(()=>{if(cancelled&&cancelled()&&controller)controller.abort();},50);
 async function worker(){
  while(queue.length&&!failed){
   check(cancelled);
   const [key,url]=queue.shift();
   const response=await fetch(url,{mode:'cors',credentials:'omit',signal:controller&&controller.signal});
   if(!response.ok)throw Error('Kunne ikke hente instrumentsample: '+key+' (HTTP '+response.status+')');
   const buffer=await decode(ctx,await response.arrayBuffer());
   if(!buffer||!buffer.length||!buffer.numberOfChannels)throw Error('Tom instrumentsample: '+key);
   check(cancelled);
   if(failed)return;
   decodedBytes+=buffer.length*buffer.numberOfChannels*4;
   if(decodedBytes>limit)throw Error('Instrumenternes samples overskrider hukommelsesgrænsen. Vælg FluidSynth eller TinySynth.');
   samples.set(key,buffer);loaded++;
   if(options.onProgress)options.onProgress(loaded/locations.size);
  }
 }
 try{
  await Promise.all(Array.from({length:Math.min(8,queue.length)},()=>worker().catch(e=>{if(!failed)failed=e;if(controller)controller.abort();throw failed;})));
  check(cancelled);
 }catch(e){samples.clear();if(cancelled&&cancelled())throw abortError();throw failed||e;}
 finally{clearInterval(poll);}
 const gains=new Map(),inputs=new Map(),expressionNodes=[],active=new Set();
 let master,room,timer,next=0;
 const api={duration:musicalDuration+2,fadeLength:2000,beatsPerMeasure:meta.beats,millisecondsPerMeasure:meta.ms,flattened:meta.sequence,
  audioBuffers:[],directSource:[],_huwikiParts:parts,isRunning:false,startTimeSec:undefined,pausedTimeSec:undefined,
  stats:{sampleCount:samples.size,pcmBytes:decodedBytes,scheduled:true},
  start,resume:start,pause,stop,seek,finished:stop,disposeMixer:stop,getIsRunning:()=>api.isRunning,getAudioBuffer:()=>undefined,setVolumes,scheduleAhead};
 function setVolumes(){
  const cfg=getConfig();
  for(const [part,g] of gains)g.gain.setTargetAtTime(Accompaniment.channelGain(part,cfg),ctx.currentTime,.015);
  if(room)room.update([...gains.values()],cfg.reverb/100);
 }
 function cleanup(item,halt){
  if(!active.has(item))return;active.delete(item);
  item.source.onended=null;
  if(halt)try{item.source.stop();}catch(e){}
  item.source.disconnect();item.gain.disconnect();
 }
 function stop(){
  const elapsed=api.isRunning?ctx.currentTime-api.startTimeSec:api.pausedTimeSec||0;
  clearInterval(timer);api.isRunning=false;
  for(const item of active)cleanup(item,true);
  if(room){room.dispose();room=null;}
  for(const node of expressionNodes)node.disconnect();expressionNodes.length=0;
  for(const g of gains.values())g.disconnect();gains.clear();inputs.clear();
  if(master){master.disconnect();master=null;}
  api.startTimeSec=api.pausedTimeSec=undefined;
  return Math.max(0,Math.min(api.duration,elapsed));
 }
 function pause(){api.pausedTimeSec=stop();return api.pausedTimeSec;}
 function schedule(event,position){
  const {note,key,instrument}=event,buffer=samples.get(key);
  const end=note.end+(programOffsets[instrument]||0)/1000-noteEnd;
  const naturalEnd=Math.max(note.start+.005,event.own?note.start+buffer.duration:end);
  if(naturalEnd+fade<=position)return;
  const at=Math.max(ctx.currentTime,api.startTimeSec+note.start);
  const offset=Math.max(0,position-note.start);
  const rate=Slides.glideRate(note.cents||0,note.glideCents||0,note.glideDuration||0,offset,note.hammer);
  const sampleOffset=Slides.glideOffset(note.cents||0,note.glideCents||0,note.glideDuration||0,offset,note.hammer);
  if(sampleOffset>=buffer.duration)return;
  const release=Math.max(at,api.startTimeSec+naturalEnd),finish=api.startTimeSec+naturalEnd+fade;
  if(finish<=at)return;
  const source=ctx.createBufferSource(),gain=ctx.createGain(),level=note.velocity/96*multiplier;
  source.buffer=buffer;source.playbackRate.setValueAtTime(rate,at);
  if(note.glideDuration>offset&&note.glideCents){
   const target=Math.pow(2,(note.cents||0)/1200),time=at+note.glideDuration-offset;
   if(note.hammer)source.playbackRate.setValueAtTime(target,time);
   else source.playbackRate.exponentialRampToValueAtTime(target,time);
  }
  gain.gain.setValueAtTime(level*Math.min(1,Math.max(0,(finish-at)/fade)),at);
  if(release>at)gain.gain.setValueAtTime(level,release);
  gain.gain.linearRampToValueAtTime(0,finish);
  source.connect(gain);gain.connect(inputs.get(note.part));
  const item={source,gain};active.add(item);
  source.onended=()=>cleanup(item,false);
  source.start(at,sampleOffset);source.stop(finish);
 }
 function scheduleAhead(seconds){
  if(!api.isRunning)return;
  const position=ctx.currentTime-api.startTimeSec;
  while(next<events.length&&events[next].note.start<position+seconds)schedule(events[next++],position);
 }
 function tick(){
  if(!api.isRunning)return;
  if(cancelled&&cancelled()){stop();return;}
  if(ctx.currentTime-api.startTimeSec>=api.duration){stop();if(api.onEnded)api.onEnded(api.callbackContext);return;}
  scheduleAhead(.3);
 }
 function start(){
  if(api.isRunning)return;check(cancelled);
  const offset=api.pausedTimeSec||0,cfg=getConfig();
  try{
   master=ctx.createDynamicsCompressor();master.connect(ctx.destination);
   room=Accompaniment.createRoom(ctx,master);
   for(const part of parts){
    const g=ctx.createGain();g.gain.value=Accompaniment.channelGain(part,cfg);g.connect(master);gains.set(part,g);
   }
   // Building the effects graph can take part of a short pickup. Start its clock afterwards.
   setVolumes();
   const when=ctx.currentTime;
   for(const [part,g] of gains){
    inputs.set(part,meta.sequence.huwabcExpression?Accompaniment.expressionInput(ctx,g,meta.sequence,part,meta.secondsPerWhole,when,offset,expressionNodes):g);
   }
   api.isRunning=true;api.startTimeSec=when-offset;api.pausedTimeSec=undefined;next=0;
   timer=setInterval(tick,35);tick();
   // Queue the opening attacks before painting the score can delay the timer.
   scheduleAhead(2);
  }catch(e){stop();throw e;}
 }
 function seek(value,units){
  const seconds=units==='seconds'?value:units==='beats'?value*meta.ms/meta.beats/1000:value*musicalDuration;
  if(!Number.isFinite(seconds))return;
  const resume=api.isRunning;stop();api.pausedTimeSec=Math.min(api.duration,Math.max(0,seconds));if(resume)start();
 }
 return api;
};
