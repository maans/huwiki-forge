import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const load=async(path,need={})=>{const m={exports:{}};vm.runInThisContext('(function(module,exports,require){'+await readFile(new URL('../plugins/'+path,import.meta.url),'utf8')+'\n})')(m,m.exports,n=>{if(need[n])return need[n];throw Error(n);});return m.exports;};
const wiki=list=>{const all=new Map(list.map(f=>[f.title,{fields:f}]));return {getTiddler:t=>all.get(t),allTitles:()=>[...all.keys()],tiddlerExists:t=>all.has(t),set:f=>all.set(f.title,{fields:f})};};
const Mini=await load('abc/src/mini-recording.js',{'$:/plugins/huwiki/abc/recording-tap.js':{}});
const text=Buffer.from('not really a film').toString('base64');
test('a tune plays the sound or video that lies in the wiki',async()=>{
 const w=wiki([{title:'Tune','repertoire-audio':'Film.mp4','repertoire-audio-sync':'[{"time":1,"measure":1,"visit":0}]'},{title:'Film.mp4',type:'video/mp4',text}]);
 const r=Mini.recording(w,'Tune');assert.equal(r.mediaType,'video');assert.equal(r.asset,'Film.mp4');assert.match(r.src,/^blob:/);assert.equal(r.sync.length,1);
 assert.equal(await(await fetch(r.src)).text(),'not really a film');
 assert.equal(Mini.recording(w,'Tune').src,r.src,'one address');
 w.set({title:'Film.mp4',type:'video/mp4',text:Buffer.from('new').toString('base64')});assert.notEqual(Mini.recording(w,'Tune').src,r.src,'a new file');
});
test('a recording beside the wiki keeps its address, and other tiddlers are not played',()=>{
 const w=wiki([{title:'A','repertoire-audio':'x.mp3'},{title:'x.mp3',type:'audio/mpeg',_canonical_uri:'./x.mp3',text:''},{title:'B','repertoire-audio':'note'},{title:'note',type:'text/vnd.tiddlywiki',text:'hi'},{title:'C','repertoire-audio':'bad'},{title:'bad',type:'audio/mpeg',_canonical_uri:'javascript:alert(1)'}]);
 assert.equal(Mini.recording(w,'A').src,'./x.mp3');assert.equal(Mini.recording(w,'B').src,'');assert.equal(Mini.recording(w,'C').src,'');
});
test('bars of even length are trusted, and others are not',async()=>{
 const Align=await load('audiosuite-abc/src/align.js'),form=Array.from({length:12},(_,i)=>({measure:i+1,start:i,length:1}));
 assert.equal(Align.regular(form.map((f,i)=>({time:i*2+(i%2)*.05,visit:i})),form),true);
 assert.equal(Align.regular(form.map((f,i)=>({time:i*i*.4,visit:i})),form),false);
});
