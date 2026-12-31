import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const F={};new Function('exports',readFileSync(new URL('../plugins/audiosuite-abc/src/mp4-sound.js',import.meta.url),'utf8'))(F);
const demo=JSON.parse(JSON.parse(readFileSync(new URL('../plugins/audiosuite-examples/dist/plugin.json',import.meta.url),'utf8')).text).tiddlers;
const film=Object.values(demo).find(t=>t.type==='video/mp4'),bytes=(b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length))(Buffer.from(film.text,'base64')),track=F.track(bytes);
// A browser: reads the sound in the file it is given; a film only halfway.
function browser(half){const rate=1000,calls=[];const buffer=(channels,length,r)=>{const d=Array.from({length:channels},()=>new Float32Array(length));return {numberOfChannels:channels,length,sampleRate:r,duration:length/r,getChannelData:c=>d[c],copyToChannel(x,c,at=0){d[c].set(x,at);}};};
 return {calls,make:buffer,decode:async data=>{const t=F.track(data);calls.push(data.byteLength);const n=Math.floor((t?t.seconds:1)*rate*(half(data)?.5:1)),b=buffer(2,n,rate);b.getChannelData(0).fill(.5);return b;}};}
const isFilm=d=>Buffer.from(d).includes('vide');
test('the sound of a film is found, and taken out with every packet',()=>{
 assert.ok(track.seconds>1&&track.packets.length>50);const alone=F.track(F.m4a(track));assert.equal(alone.packets.length,track.packets.length);assert.ok(Math.abs(alone.seconds-track.seconds)<.03);
 for(const i of [0,17,track.packets.length-1]){const p=track.packets[i],q=alone.packets[i];assert.deepEqual(new Uint8Array(alone.bytes,q.at,q.size),new Uint8Array(bytes,p.at,p.size));}
 const s=new Uint8Array(F.adts(track));let at=0,n=0;while(at<s.length){assert.equal(s[at],255);at+=(s[at+3]&3)<<11|s[at+4]<<3|s[at+5]>>5;n++;}assert.equal(at,s.length);assert.equal(n,track.packets.length);
 assert.equal(F.track(new TextEncoder().encode('ID3 not a film at all').buffer),null);
});
test('a browser that reads everything is only asked once',async()=>{const b=browser(()=>false),r=await F.read(bytes,b.decode,b.make);assert.equal(b.calls.length,1);assert.ok(Math.abs(r.duration-track.seconds)<.03);});
test('half of the sound is noticed, and the rest is read',async()=>{const b=browser(isFilm),r=await F.read(bytes,b.decode,b.make);assert.equal(b.calls.length,2);assert.ok(Math.abs(r.duration-track.seconds)<.03);assert.equal(r.missing,undefined);});
test('when only short pieces can be read, they are laid in their own places',async()=>{const b=browser(d=>isFilm(d)||F.track(d).delay>0||d.byteLength===F.m4a(track).byteLength),r=await F.read(bytes,b.decode,b.make),s=r.getChannelData(0);assert.ok(Math.abs(r.duration-track.seconds)<.03);assert.ok(s[10]>0&&s[s.length-20]>0);});
test('a file that was cut off still tells how long it should be',()=>{const t=F.track(bytes.slice(0,Math.floor(bytes.byteLength*.6)));assert.ok(!t||t.seconds===track.seconds&&t.packets.length<track.packets.length);});
test('when nothing helps, it is told how much is missing; a broken file still fails',async()=>{
 const b=browser(()=>true),r=await F.read(bytes,b.decode,b.make);assert.ok(r.missing>track.seconds*.4);
 await assert.rejects(F.read(new ArrayBuffer(40),async()=>{throw Error('no');},b.make),/no/);
});
