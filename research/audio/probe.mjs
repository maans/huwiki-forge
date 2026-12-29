// Optional experiment. Local npm model + a synthetic tuning tone, no recordings.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {draft} from './draft.mjs';
const require=createRequire(import.meta.url);
const {BasicPitch,outputToNotesPoly,noteFramesToTime}=require('@spotify/basic-pitch');
const tf=require('@tensorflow/tfjs');
const dir=dirname(require.resolve('@spotify/basic-pitch/model/model.json'));
const {modelTopology,weightsManifest}=JSON.parse(await readFile(join(dir,'model.json'),'utf8'));
const bytes=await readFile(join(dir,'group1-shard1of1.bin'));
const model=tf.loadGraphModel(tf.io.fromMemory({modelTopology,weightSpecs:weightsManifest[0].weights,
 weightData:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}));
const engine=new BasicPitch(model),frames=[],onsets=[];
const signal=Float32Array.from({length:44100},(_,i)=>{
 const t=i/22050;
 return t>=0.5&&t<1.5?0.35*Math.sin(2*Math.PI*440*t):0;
});
await engine.evaluateModel(signal,(f,o)=>{frames.push(...f);onsets.push(...o);},()=>{});
const events=noteFramesToTime(outputToNotesPoly(frames,onsets,0.25,0.25,5));
console.log(JSON.stringify({events,...draft(events,{beats:4,bpm:120,swing:0.5,seconds:2})},null,2));
(await model).dispose();
