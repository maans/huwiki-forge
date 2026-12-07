import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const root=path.resolve(import.meta.dirname,'..');
async function load(){
 const tapSource=await readFile(path.join(root,'plugins/abc/src/recording-tap.js'),'utf8');
 const recordingSource=await readFile(path.join(root,'plugins/abc/src/mini-recording.js'),'utf8');
 const tap={};runInNewContext(tapSource,{exports:tap});
 const recording={};const objects=new Map();
 class Tiddler {
  constructor(old,fields){this.fields={...(old?.fields||old||{}),...(fields||{})};}
 }
 const original={title:'Test song','repertoire-audio':'./test.mp3',
  'repertoire-audio-lyrics':JSON.stringify([{start:0,end:10,text:'one two three four five six'}]),
  'repertoire-audio-order':JSON.stringify([1,2,3,4]),'repertoire-audio-sync':'[]'};
 objects.set('Test song',new Tiddler(original));
 const wiki={getTiddler:title=>objects.get(title),addTiddler:t=>objects.set(t.fields.title,t)};
 runInNewContext(recordingSource,{exports:recording,$tw:{Tiddler},
  require:name=>{
   assert.equal(name,'$:/plugins/huwiki/abc/recording-tap.js');
   return tap;
  }});
 return {recording,objects,wiki};
}

test('existing T/Y markers survive new optional downbeat lyric anchors',async()=>{
 const {recording}=await load();
 const marks=[{time:0.1,measure:1,visit:0,beat:1},
  {time:0.5,measure:1,visit:0,beat:2},
  {time:2,measure:2,visit:1,beat:1,lyricLine:0,lyricWord:4,lyricSource:'manual'}];
 assert.equal(JSON.stringify(recording.cues(JSON.stringify(marks))),JSON.stringify(marks));
 assert.equal(recording.wordAtTime([{start:0,end:4,text:'one two three four'}],1.2).word,1);
 assert.equal(recording.wordAtTime([{start:0,end:4,text:'one two three four'}],4.2),null);
 const anchors=recording.downbeatWordAnchors(marks,[{start:0,end:4,text:'one two three four five six'}]);
 assert.equal(anchors.length,2,'Y has no word anchor');
 assert.equal(anchors[0].word,'one','historical T gets provisional word without overwriting cue');
 assert.equal(anchors[0].confirmed,false);
 assert.equal(anchors[1].word,'five','existing manual annotation overrides estimates');
 assert.equal(anchors[1].confirmed,true);
});

test('one lyric word tap creates or corrects only a first-beat anchor',async()=>{
 const {recording,objects,wiki}=await load();
 const doc=svgDocument();doc.defaultView.addEventListener=()=>{};
 doc.defaultView.removeEventListener=()=>{};
 const host=doc.createElement('div');doc.body.appendChild(host);
 const player=recording.mount(host,{wiki,title:'Test song',
  getMeasureCount:()=>4,getPerformanceOrder:()=>[1,2,3,4],getBeatsPerMeasure:()=>4});
 player.show();
 const audio=host.querySelector('audio');audio.paused=false;audio.currentTime=1;
 audio.play=()=>{audio.paused=false;return Promise.resolve();};
 audio.pause=()=>{audio.paused=true;};
 const align=host.querySelector('.huwabc-mini-recording-align');
 align.open=true;align.dispatch('toggle');
 const words=host.querySelectorAll('.huwabc-mini-recording-word');
 assert.equal(words.length,6);
 words[2].click(); // first tap marks beat one AND selects the word
 let marks=player.cues();
 assert.equal(marks.length,1);
 assert.deepEqual([marks[0].measure,marks[0].visit,marks[0].beat],[1,0,1]);
 assert.equal(marks[0].lyricWord,2);
 assert.equal(marks[0].lyricSource,'manual');
 audio.currentTime=1.5;words[3].click(); // correct an existing T, no new beat
 marks=player.cues();
 assert.equal(marks.length,1);
 assert.equal(marks[0].lyricWord,3);
 audio.currentTime=3;host.querySelector('.huwabc-mini-recording-tap').click();
 marks=player.cues();
 assert.equal(marks.length,2);
 assert.equal(marks[1].beat,1);
 assert.equal(marks[1].lyricSource,'estimated');
 audio.currentTime=3.5;host.querySelector('.huwabc-mini-recording-beat').click();
 marks=player.cues();
 assert.equal(marks.length,3);
 assert.equal(marks[2].beat,2);
 assert.equal(marks[2].lyricWord,undefined); // Y never needs an extra word
 audio.currentTime=5;words[4].click();
 marks=player.cues();
 assert.equal(marks.length,4);
 assert.equal(marks[3].measure,3);
 assert.equal(marks[3].lyricWord,4);
 assert.equal(marks[3].lyricSource,'manual');
 const sidecar=objects.get(recording.syncTitle('Test song'));
 assert.ok(sidecar);
 assert.equal(JSON.parse(sidecar.fields['repertoire-audio-sync']).length,4);
 assert.equal(JSON.parse(sidecar.fields['repertoire-audio-sync'])[3].lyricWord,4);
 align.open=false;align.dispatch('toggle');
 audio.currentTime=7;words[1].click(); // listening mode seeks; must not overwrite
 assert.equal(player.cues().length,4);
 assert.equal(audio.currentTime,0);
 player.destroy();
});

test('portable recording reads sibling audio first on file pages and retains HTTPS fallback',async()=>{
 const {recording,objects,wiki}=await load();
 const source=objects.get('Test song').fields;
 source['repertoire-audio']='https://example.org/audio/test.mp3';
 source['repertoire-audio-local']='./test.mp3';
 assert.equal(recording.recording(wiki,'Test song').localSrc,'./test.mp3');
 const doc=svgDocument();doc.defaultView.location={protocol:'file:'};
 doc.defaultView.addEventListener=()=>{};doc.defaultView.removeEventListener=()=>{};
 const host=doc.createElement('div');doc.body.appendChild(host);
 const player=recording.mount(host,{wiki,title:'Test song',getMeasureCount:()=>4});
 const sources=host.querySelectorAll('audio source');
 assert.deepEqual(sources.map(s=>s.src),['./test.mp3','https://example.org/audio/test.mp3']);
 assert.equal(host.querySelector('audio').getAttribute('src'),null);
 player.destroy();
});

test('hosted recording streams the canonical HTTPS file directly',async()=>{
 const {recording,objects,wiki}=await load();
 const source=objects.get('Test song').fields;
 source['repertoire-audio']='https://example.org/audio/test.mp3';
 source['repertoire-audio-local']='./test.mp3';
 const doc=svgDocument();doc.defaultView.location={protocol:'https:'};
 doc.defaultView.addEventListener=()=>{};doc.defaultView.removeEventListener=()=>{};
 const host=doc.createElement('div');doc.body.appendChild(host);
 const player=recording.mount(host,{wiki,title:'Test song',getMeasureCount:()=>4});
 assert.equal(host.querySelector('audio').src,'https://example.org/audio/test.mp3');
 assert.equal(host.querySelectorAll('audio source').length,0);
 player.destroy();
});
