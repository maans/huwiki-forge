import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const bundled=JSON.parse(JSON.parse(readFileSync(path.join(root,'plugins/abc/dist/plugin.json'),'utf8')).text).tiddlers;
function setup(){
 const cache={},intervals=new Set(),timeouts=[],contexts=[],pending=[];
 const param=(value=0)=>({value,setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.value=v;},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}});
 class Context{
  constructor(){this.currentTime=1;this.sampleRate=8000;this.state='running';this.nodes=[];this.destination={type:'destination'};contexts.push(this);}
  node(type){const n={type,connections:new Set(),connect(dest){this.connections.add(dest);},disconnect(dest){if(dest)this.connections.delete(dest);else this.connections.clear();}};this.nodes.push(n);return n;}
  createGain(){return Object.assign(this.node('gain'),{gain:param(1)});}
  createBiquadFilter(){return Object.assign(this.node('filter'),{frequency:param(),Q:param()});}
  createOscillator(){return Object.assign(this.node('osc'),{frequency:param(),detune:param(),start(){this.started=true;},stop(at){this.stopAt=at;}});}
  createConvolver(){return this.node('convolver');}
  createBuffer(channels,length,sampleRate){const data=Array.from({length:channels},()=>new Float32Array(length));return {length,sampleRate,numberOfChannels:channels,getChannelData:i=>data[i]};}
  resume(){this.state='running';return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
 }
 const sample={prepare:(ctx,root,mode,timbre,signal)=>new Promise(resolve=>pending.push({resolve,signal,root,mode,timbre})),play(ctx,data,master){const n=ctx.node('sample');n.connect(master);n.started=true;n.stop=function(at){this.stopAt=at;};return n;}};
 function load(name){
  if(name.endsWith('/drone-samples.js'))return sample;
  if(cache[name])return cache[name];
  const module={exports:{}};cache[name]=module.exports;
  const local=path.join(root,'plugins/abc/src',name.split('/').at(-1));
  runInNewContext(existsSync(local)?readFileSync(local,'utf8'):bundled[name].text,{module,exports:module.exports,require:load,console,AbortController,window:{AudioContext:Context},setInterval(fn){intervals.add(fn);return fn;},clearInterval(fn){intervals.delete(fn);},setTimeout(fn){timeouts.push(fn);return fn;},clearTimeout(){}});
  return cache[name]=module.exports;
 }
 return {A:load('$:/plugins/huwiki/abc/accompaniment.js'),Context,contexts,intervals,timeouts,pending};
}
const tick=async()=>{await Promise.resolve();await Promise.resolve();};
test('live switches from acoustic sample to both synth drones reuse the running transport context and cancel pending samples',async()=>{
 const {A,Context,contexts,pending,intervals,timeouts}=setup();
 const ctx=new Context();let cfg=A.clean({droneEnabled:true,droneVolume:50,droneTimbre:'tanpura-recorded',reverb:0});
 const drone=A.createDrone(()=>cfg,()=> 'X:1\nK:A',()=>ctx);
 assert.equal(drone.start(),true);assert.equal(pending.length,1);
 cfg={...cfg,droneTimbre:'shruti'};drone.configure();
 assert.equal(pending[0].signal.aborted,true);
 pending[0].resolve({});await tick();assert.equal(ctx.nodes.filter(n=>n.type==='sample').length,0);
 const oscillators=ctx.nodes.filter(n=>n.started);assert.ok(oscillators.length>=8);
 assert.ok(oscillators.some(n=>Math.abs(n.frequency.value-110)<.01),'A tonic');
 const shrutiMaster=ctx.nodes.filter(n=>n.connections.has(ctx.destination)).at(-1);assert.equal(shrutiMaster.gain.value,.4);
 cfg={...cfg,droneTimbre:'tanpura'};drone.configure();
 assert.equal(intervals.size,1);assert.ok(oscillators.every(n=>n.stopAt>ctx.currentTime));
 const plucks=ctx.nodes.filter(n=>n.started).slice(oscillators.length);assert.equal(plucks.length,5);
 assert.ok(plucks.every(n=>n.stopAt>ctx.currentTime));assert.equal(contexts.length,1);
 cfg={...cfg,reverb:100};drone.configure();
 const convolver=ctx.nodes.find(n=>n.type==='convolver');assert.ok(convolver);
 assert.ok(ctx.nodes.some(n=>n.connections.has(convolver)&&n.gain.value===.4));
 const wet=[...convolver.connections][0];assert.equal(wet.gain.value,1);
 cfg={...cfg,reverb:0};drone.configure();assert.equal(wet.gain.value,0);
 drone.stop();timeouts.forEach(fn=>fn());
 assert.equal(intervals.size,0);assert.equal(ctx.state,'running','never close the transport context');assert.equal(drone.isPlaying(),false);
});
test('standalone switches reuse owned context, stop releases it, and recorded sound also uses room',async()=>{
 const {A,contexts,pending,timeouts}=setup();let cfg=A.clean({droneEnabled:true,droneTimbre:'shruti',reverb:65});
 const drone=A.createDrone(()=>cfg,()=> 'K:C');
 assert.equal(drone.start(),true);
 cfg={...cfg,droneTimbre:'tanpura-recorded'};drone.configure();assert.equal(contexts.length,1);
 pending[0].resolve({});await tick();
 const ctx=contexts[0],source=ctx.nodes.find(n=>n.type==='sample');
 assert.ok(source.started);const bus=[...source.connections][0];assert.ok([...bus.connections].some(n=>n.type==='convolver'));
 drone.stop();timeouts.forEach(fn=>fn());assert.equal(ctx.state,'closed');
});
test('room has a substantial normalized stereo tail; 0% is dry and changes do not duplicate sends',()=>{
 const {A,Context}=setup(),ctx=new Context(),dry=ctx.createGain();dry.connect(ctx.destination);
 const room=A.createRoom(ctx);room.update([dry],0);assert.equal(ctx.nodes.filter(n=>n.type==='convolver').length,0);
 room.update([dry],1);const conv=ctx.nodes.find(n=>n.type==='convolver'),wet=[...conv.connections][0];
 assert.equal(conv.normalize,false);assert.equal(wet.gain.value,1);
 for(let c=0;c<2;c++){
  const ir=conv.buffer.getChannelData(c),energy=ir.reduce((sum,x)=>sum+x*x,0);
  assert.ok(Math.abs(energy-.81)<1e-5);assert.ok(ir.slice(ctx.sampleRate*.2).some(x=>Math.abs(x)>1e-4));
 }
 room.update([dry],.5);assert.equal(wet.gain.value,.5);assert.equal(dry.connections.size,2);
 room.update([dry],0);assert.equal(wet.gain.value,0);assert.ok(dry.connections.has(ctx.destination));
 room.dispose();assert.equal(dry.connections.size,1);assert.equal(dry.connections.has(ctx.destination),true);
});
