import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const load=async path=>JSON.parse(await readFile(new URL('../plugins/'+path,import.meta.url)));
const original=await load('audiosuite/src/upstream-plugin.json');
const pkg=await load('audiosuite/staging/plugin.json'),extra=await load('audiosuite-forge/staging/plugin.json');
const old=JSON.parse(original.text).tiddlers,items=JSON.parse(pkg.text).tiddlers;
const id=pkg.title;
test('pinned AudioSuite source, identity and attribution retained separately',()=>{
 assert.equal(id,'$:/plugins/NoteStreams/AudioSuite');assert.equal(original.title,id);
 assert.equal(pkg.license,'MIT');assert.match(pkg.author,/Thomas E. Tuoti/);
 assert.equal(extra.dependents,id);
 assert.deepEqual(old[id+'/license'],items[id+'/license']);assert.equal(Object.keys(old).length,42);
 assert.equal(old[id+'/configuration/transcriptions/api-key'].text,'');
 assert.ok(Object.values(items).every(t=>!/^(audio|video)\//.test(t.type)));
});
test('both transcription paths, provider endpoints and key configuration are absent from review packages',()=>{
 for(const pack of [pkg,extra]){
  assert.doesNotMatch(pack.text,/configuration\/transcriptions|api-key|api\.openai|transcription-service|TranscriptionService|_editTranscription|_transcribe|Authorization|Bearer |new FormData/i);
  for(const t of Object.values(JSON.parse(pack.text).tiddlers)){
   if(!t['module-type'])continue;
   if(/fetch\(|XMLHttpRequest/.test(t.text))assert.ok(t.title.endsWith('/audio-loader.js'));
   assert.doesNotMatch(t.text,/method\s*:\s*['"]POST/i);
  }
 }
});
test('milliseconds survive persistence, formatting, parsing and roundoff across a minute',()=>{
 const mod={exports:{}};
 runInNewContext(items[id+'/js/audio-utils.js'].text,{module:mod});
 const utils=mod.exports;
 const exports={},wiki={getTiddler:()=>({fields:{text:'note'}}),addTiddler(t){this.saved=t.fields;}};
 runInNewContext(items[id+'/js/waveform-editor/waveform-editor-widget.js'].text,{
  exports,require:name=>name.endsWith('audio-utils.js')?utils:{widget:class {}},
  $tw:{Tiddler:class{constructor(original,fields){this.fields=fields;}}}
 });
 const e=Object.create(exports['waveform-editor'].prototype);
 Object.assign(e,{wiki,attrTiddler:'N',attrStartTime:59.9998,attrEndTime:3601.1234});
 e._persistTimes();
 assert.equal(wiki.saved['start-timecode'],'01:00');
 assert.equal(wiki.saved['end-timecode'],'01:00:01.123');
 assert.equal(utils.parseTime(wiki.saved['end-timecode']),3601.123);
 assert.equal(wiki.saved.text,'note');assert.equal(wiki.saved['end-seconds'],'3601.123');
 assert.equal(utils.resolveAudioSrc({getTiddler:t=>t==='N'?{fields:{track:'./fil.mp3'}}:null},'N','track'),'./fil.mp3');
});
