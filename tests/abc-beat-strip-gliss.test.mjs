import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const load=name=>{const module={exports:{}};runInNewContext(readFileSync(new URL('../plugins/abc/src/'+name,import.meta.url),'utf8'),{module,exports:module.exports});return module.exports;};

test('a passive beat strip follows ABC or synchronized recording, not an unsynchronized source',()=>{
 const T=load('transport-controls.js'),doc=svgDocument(),host=doc.createElement('div');doc.body.appendChild(host);
 const beat={available:true,cells:[{beat:1,subdivision:1,first:true},{beat:1,subdivision:2},{beat:2,subdivision:1,first:true},{beat:2,subdivision:2}],groups:[2,2],active:1,progress:.25};
 const t=T.mount(host,{getState:()=>({available:true,beat,duration:1000})});
 const strip=host.querySelector('.huwabc-transport-beats');assert.ok(strip);assert.equal(strip.tagName,'DIV');assert.equal(strip.dataset.active,'1');
 assert.equal(host.querySelector('.huwabc-transport-sound'),null);
 t.setMediaActive(true);assert.equal(strip.hidden,true);
 t.setMediaBeat({...beat,active:3,progress:.75});assert.equal(strip.hidden,false);assert.equal(strip.dataset.active,'3');
 t.setMediaBeat(null);assert.equal(strip.hidden,true);
 t.setMediaActive(false);assert.equal(strip.dataset.active,'1');assert.equal(strip.hidden,false);
 t.destroy();
});

test('the ABC beat button cycles audio modes while leaving the position and recording alone',()=>{
 const T=load('transport-controls.js'),doc=svgDocument(),host=doc.createElement('div');doc.body.appendChild(host);
 const beat={available:true,cells:[{beat:1,subdivision:1,first:true}],groups:[1],active:0,progress:.25};
 const state={available:true,audioMode:'sound',beat,duration:1000,position:250};
 const switched=[],seeked=[];
 const t=T.mount(host,{getState:()=>state,onAudioMode:mode=>{switched.push(mode);state.audioMode=mode;},onSeek:ms=>seeked.push(ms)});
 const button=host.querySelector('.huwabc-transport-beat-button');
 assert.equal(button.tagName,'BUTTON');assert.equal(button.type,'button');
 assert.equal(button.querySelector('.huwabc-transport-beats').tagName,'SPAN');
 const label=button.querySelector('.huwabc-transport-beat-mode');
 assert.equal(label.textContent,'Lyd');
 button.click();assert.equal(label.textContent,'Lydløs');
 button.click();assert.equal(label.textContent,'Metronom');
 button.click();assert.equal(label.textContent,'Lyd');
 assert.deepEqual(switched,['silent','metronome','sound']);
 t.setMediaActive(true);t.setMediaBeat(beat);
 assert.equal(button.hidden,false);assert.equal(button.disabled,true);button.click();
 assert.deepEqual(switched,['silent','metronome','sound']);
 assert.deepEqual(seeked,[]);assert.equal(state.position,250);
 t.destroy();
});

test('explicit glissando pairs are detected and joined without modifying the written pitches',()=>{
 const S=load('audio-sequence.js'),source='!glissando(!C!glissando)!G',target=source.indexOf('!glissando)!');
 const sequence={tracks:[[{cmd:'note',pitch:60,instrument:25,volume:90,start:0,duration:.125,startChar:0,endChar:target},{cmd:'note',pitch:67,instrument:25,volume:90,start:.125,duration:.375,startChar:target,endChar:source.length}]]};
 S.markGlides(sequence,source);assert.equal(sequence.huwabcGlides,1);
 const result=S.collapseGlides(S.notesFromSequence(sequence,2));
 assert.equal(result.length,1);assert.equal(result[0].pitch,67);assert.equal(result[0].start,0);assert.equal(result[0].end,1);assert.equal(result[0].glideDuration,.25);assert.equal(result[0].glideCents,-700);
 assert.equal(sequence.tracks[0].length,2);
 assert.ok(Math.abs(S.glideRate(0,-700,.25,0)-2**(-7/12))<1e-10);
 assert.equal(S.glideRate(0,-700,.25,.25),1);
 assert.ok(S.glideRate(0,700,.25,0)>1);
 assert.ok(S.glideOffset(0,-700,.25,.25)<.25);
});
