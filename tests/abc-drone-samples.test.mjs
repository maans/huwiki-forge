import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=new URL('../plugins/abc/src/',import.meta.url),assets=new URL('../assets/music/drones/',import.meta.url);
const samples=readFileSync(new URL('drone-samples.js',src),'utf8');
const code=readFileSync(new URL('accompaniment.js',src),'utf8');
function moduleFor(options={}){const exports={};runInNewContext(samples,{exports,...options});return exports;}
function audioBuffer(rate=800,seconds=6){
 const size=Math.round(rate*seconds),c=[new Float32Array(size),new Float32Array(size)];
 return {length:size,numberOfChannels:2,sampleRate:rate,duration:seconds,getChannelData:i=>c[i]};
}
function mockContext(){return {sampleRate:800,currentTime:1,createBuffer:(c,n,s)=>audioBuffer(s,n/s),decodeAudioData(_bytes,ok){const b=audioBuffer();for(let i=0;i<b.length;i++){b.getChannelData(0)[i]=Math.sin(i*.22)*Math.exp(-i/1200);b.getChannelData(1)[i]=b.getChannelData(0)[i]*.94;}ok(b);return Promise.resolve(b);},createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};},createBufferSource(){return {playbackRate:{},connect(){},disconnect(){},start(t){this.started=t;}};}};}

test('all 12 tonics choose a nearby, correctly pitched acoustic loop; Ma and Pa never get interchanged',()=>{
 const s=moduleFor();for(let root=0;root<12;root++)for(const mode of ['sa-pa','sa-ma']){const r=s.recordingFor(root,mode);assert.equal(r.recording.mode,mode);assert.ok(r.rate>.65&&r.rate<1.5);const midi=69+12*Math.log2(r.recording.saHz*r.rate/440);assert.ok(Math.abs(midi-Math.round(midi))<1e-8);assert.equal((Math.round(midi)+120)%12,root);}
 assert.equal(s.recordingFor(11,'sa-pa').recording.file,'tanpura-pa-b.flac');assert.equal(s.recordingFor(4,'sa-pa').recording.file,'tanpura-pa-e.flac');assert.equal(s.recordingFor(1,'sa-pa').recording.file,'tanpura-pa-cs.flac');assert.equal(s.recordingFor(0,'sa'),null);
});
test('asset metadata matches actual files, with no implausible seam discontinuity or clipping',()=>{
 const rows=JSON.parse(readFileSync(new URL('loop-analysis.json',assets),'utf8'));assert.equal(rows.length,4);
 for(const row of rows){const file=new URL(row.file,assets);assert.equal(statSync(file).size,row.bytes);assert.equal(readFileSync(file).subarray(0,4).toString(),'fLaC');assert.ok(row.seamStep<row.adjacentStepP99);assert.ok(row.peak<.85);assert.ok(row.seconds>15);assert.equal(row.channels,2);}
});
test('sample blend uses existing bank, renders a circular finite stereo buffer with safe gain and distinct interval',async()=>{
 const urls=[],s=moduleFor({fetch:async(url)=>{urls.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};}}),ctx=mockContext();
 const blend=await s.prepare(ctx,1,'sa-ma','tanpura-samples');assert.equal(blend.kind,'layered');assert.equal(blend.rate,1);assert.ok(urls.some(x=>x.endsWith('/sitar-mp3/Db3.mp3')));assert.ok(urls.some(x=>x.endsWith('/sitar-mp3/Gb3.mp3')));assert.ok(urls.some(x=>x.endsWith('/acoustic_guitar_steel-mp3/Db2.mp3')));
 for(let c=0;c<2;c++){let a=blend.buffer.getChannelData(c),peak=0;for(const n of a){assert.ok(Number.isFinite(n));peak=Math.max(peak,Math.abs(n));}assert.ok(peak>.05&&peak<=.821);assert.ok(Math.abs(a[0]-a[a.length-1])<.1);}
 const source=s.play(ctx,blend,{});assert.equal(source.loop,true);assert.equal(source.loopStart,0);assert.equal(source.loopEnd,blend.buffer.duration);assert.equal(source.started,1);
 const count=urls.length;await s.prepare(ctx,1,'sa-ma','tanpura-samples');assert.equal(urls.length,count);
});
test('recorded modes lazy-fetch only the chosen asset, and cancellation prevents stale decode',async()=>{
 let calls=[];const s=moduleFor({fetch:async url=>{calls.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};}}),ctx=mockContext();
 const p=await s.prepare(ctx,4,'sa-pa','tanpura-recorded');assert.equal(p.kind,'recording');assert.equal(calls.length,1);assert.match(calls[0],/tanpura-pa-e\.flac$/);assert.notEqual(p.rate,1);
 const abort=new AbortController();abort.abort();await assert.rejects(s.prepare(ctx,1,'sa-ma','tanpura-recorded',abort.signal),{name:'AbortError'});assert.equal(calls.length,1);
});
test('minimixer presents the new sound choices, persists interval and keeps legacy presets',()=>{
 const mixer=readFileSync(new URL('floating-mixer.js',src),'utf8');for(const mode of ['tanpura-recorded|sa-pa','tanpura-recorded|sa-ma','tanpura-samples|sa','tanpura-samples|sa-pa','tanpura-samples|sa-ma'])assert.ok(mixer.includes(mode));assert.match(mixer,/next\.droneTimbre=parts\[0\];if\(parts\[1\]\)next\.droneMode=parts\[1\]/);assert.match(code,/\['tanpura','shruti','tanpura-recorded','tanpura-samples'\]/);
});

test('Sa–Ma starts after the spoken introduction and requests a fresh cache revision',()=>{
 const rows=JSON.parse(readFileSync(new URL('loop-analysis.json',assets),'utf8'));
 const ma=rows.find(row=>row.file==='tanpura-ma-cs.flac');
 assert.ok(ma.cutStart>=15.2);assert.ok(ma.cutEnd<60);
 assert.match(moduleFor().recordingFor(1,'sa-ma').url,/tanpura-ma-cs\.flac\?v=speech-free-2$/);
});
