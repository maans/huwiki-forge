import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const R={};new Function('exports',readFileSync(new URL('../plugins/abc/src/voice-routing.js',import.meta.url),'utf8'))(R);
const voices=[{index:0,program:0},{index:1,program:33},{index:2,program:0,isPercussion:true}];
test('a notated voice takes over the bass with a bass sound, and gives it back',()=>{
 const a=R.chooseBass({bassSource:'style',drumVolume:20,bassInstrument:32},'voice:0',voices);assert.equal(a.bassSource,'voice:0');assert.equal(a.voiceSettings[0].instrument,32);assert.equal(a.drumVolume,20);
 const b=R.chooseBass(a,'style',voices);assert.equal(b.bassSource,'style');assert.equal(b.voiceSettings[0].instrument,'inherit');
});
test('a voice that already sounds as something else keeps its sound',()=>{
 assert.equal(R.chooseBass({},'voice:1',voices).voiceSettings[1],undefined);
 assert.equal(R.chooseBass({voiceSettings:{0:{instrument:58,volume:70}}},'voice:0',voices).voiceSettings[0].instrument,58);
 assert.equal(R.chooseBass({voiceSettings:{0:{instrument:'source'}}},'voice:0',voices).voiceSettings[0].instrument,'source');
 const kept={voiceSettings:{0:{instrument:58}},bassSource:'voice:0'};assert.equal(R.chooseBass(kept,'none',voices).voiceSettings[0].instrument,58);assert.equal(R.chooseBass({},'rubbish',voices).bassSource,'style');
});
