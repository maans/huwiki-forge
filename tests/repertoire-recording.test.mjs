import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const DRIVE_ID='recording_fixture_1234567890';
const OLDER_ID='older_recording_fixture_12345';
const preview=id=>'https://drive.google.com/file/d/'+id+'/preview';
const view=id=>'https://drive.google.com/file/d/'+id+'/view';
async function fixture(){
 const rows=new Map();
 class Tiddler{constructor(...args){this.fields=Object.assign({},...args.map(a=>a?.fields||a));}}
 const wiki={allTitles:()=>[...rows.keys()],getTiddler:t=>rows.get(t),getTiddlerText:(t,f='')=>rows.get(t)?.fields.text??f,getCreationFields:()=>({}),tiddlerExists:t=>rows.has(t),addTiddler:t=>rows.set(t.fields.title,t),getTiddlerList:(t,field='list')=>JSON.parse(rows.get(t)?.fields[field]||'[]')};
 const model={};
 runInNewContext(await readFile(new URL('../plugins/repertoire/src/model.js',import.meta.url),'utf8'),{exports:model,$tw:{Tiddler,utils:{stringifyList:JSON.stringify}}});
 const add=f=>wiki.addTiddler(new Tiddler(f));
 return {wiki,model,add};
}
function importedFields(overrides={}){
 return {title:'Imported rehearsal',type:'text/vnd.tiddlywiki','repertoire-sheet-format':'lyrics','repertoire-drive-id':DRIVE_ID,'repertoire-drive-filename':'Rehearsal#09.mp3',text:'<section class="olav-drive-card olav-drive-audio"><iframe src="'+preview(DRIVE_ID)+'"></iframe></section>',...overrides};
}

test('existing MusikWiki Drive recordings are discovered without changing the saved song',async()=>{
 const {wiki,model,add}=await fixture(),fields=importedFields();add(fields);
 const before=JSON.stringify(wiki.getTiddler(fields.title).fields);
 const take=model.recording(wiki,fields.title),available=model.availableViews(wiki,fields.title);
 assert.equal(take.kind,'drive');assert.equal(take.id,DRIVE_ID);assert.equal(take.src,preview(DRIVE_ID));assert.equal(take.openUrl,view(DRIVE_ID));
 assert.equal(available.length,1);assert.equal(available[0].role,'recording');assert.equal(available[0].format,'recording');assert.equal(available[0].label,'Optagelse');
 assert.equal(model.presentation(wiki,'',fields.title).missing,false);
 assert.equal(model.notation(wiki,fields.title).recording.id,DRIVE_ID);
 assert.equal(model.matches(wiki,fields.title,{format:'recording'}),true);
 assert.equal(model.matches(wiki,fields.title,{format:'abc'}),false);
 assert.equal(model.songs(wiki)[0].fields.title,fields.title);
 assert.equal(JSON.stringify(wiki.getTiddler(fields.title).fields),before);
});

test('audio attachments and old iframe-only references retain Drive access keys',async()=>{
 const {wiki,model,add}=await fixture();
 const variants=[
  {'av-file-id':DRIVE_ID,'av-mime':'audio/mpeg','av-url':view(DRIVE_ID)+'?resourcekey=0_access-key&usp=sharing'},
  {'attachment-id':DRIVE_ID,'attachment-kind':'audio','attachment-mime':'audio/wav','attachment-url':view(DRIVE_ID)+'?resourcekey=0_access-key'},
  {'av-mime':'audio/mpeg','av-url':'https://drive.google.com/open?id='+DRIVE_ID+'&resourcekey=0_access-key'},
  {type:'audio/mpeg',_canonical_uri:preview(DRIVE_ID)+'?resourcekey=0_access-key'},
  {title:'Old take.mp3',text:'<iframe src="'+preview(DRIVE_ID)+'?resourcekey=0_access-key&amp;usp=sharing"></iframe>'},
  importedFields({text:'<section class="olav-drive-audio"><iframe src="'+preview(DRIVE_ID)+'?resourcekey=0_access-key"></iframe></section>'}),
 ];
 for(let i=0;i<variants.length;i++){
  const fields={title:'Attachment '+i,...variants[i]};add(fields);
  const take=model.recording(wiki,fields.title);
  assert.equal(take.kind,'drive',String(i));assert.equal(take.resourceKey,'0_access-key',String(i));
  assert.equal(take.src,preview(DRIVE_ID)+'?resourcekey=0_access-key');
  assert.equal(take.openUrl,view(DRIVE_ID)+'?resourcekey=0_access-key');
 }
});

test('Drive detection does not turn documents, images, videos or arbitrary iframes into recordings',async()=>{
 const {wiki,model,add}=await fixture();
 const variants=[
  {'av-file-id':DRIVE_ID,'av-mime':'image/jpeg'},
  {'av-file-id':DRIVE_ID,'av-mime':'video/mp4'},
  {'source-file-id':DRIVE_ID,'source-mime':'application/pdf'},
  {text:'<iframe src="'+preview(DRIVE_ID)+'"></iframe>'},
  {'av-mime':'audio/mpeg',text:'<iframe src="https://drive.google.com.evil.example/file/d/'+DRIVE_ID+'/preview"></iframe>'},
  {'av-mime':'audio/mpeg','av-file-id':'../../bad',text:'<iframe src="javascript:alert(1)"></iframe>'},
  {'repertoire-audio':'javascript:alert(1)'},
  {'repertoire-audio':'//evil.example/sound.mp3'},
  {'repertoire-audio-local':'https://example.org/not-a-local-file.mp3'},
 ];
 for(let i=0;i<variants.length;i++){add({title:'Invalid '+i,...variants[i]});assert.equal(model.recording(wiki,'Invalid '+i),null,String(i));}
});

test('native recording URLs, local files and linked audio tiddlers are available without ABC',async()=>{
 const {wiki,model,add}=await fixture();
 add({title:'Direct','repertoire-audio':'https://example.org/rehearsal.mp3','repertoire-audio-local':'./rehearsal.mp3'});
 add({title:'Audio asset',type:'audio/mpeg',_canonical_uri:'https://example.org/asset.mp3'});
 add({title:'Linked song','repertoire-audio':'Audio asset','repertoire-audio-title':'Last rehearsal'});
 add({title:'Local only','repertoire-audio-local':'./practice/take.mp3'});
 add({title:'Embedded',type:'audio/ogg',text:'T2dnUw=='});
 add({title:'Cycle A','repertoire-audio':'Cycle B'});add({title:'Cycle B','repertoire-audio':'Cycle A'});
 const direct=model.recording(wiki,'Direct');assert.equal(direct.kind,'audio');assert.equal(direct.src,'https://example.org/rehearsal.mp3');assert.equal(direct.localSrc,'./rehearsal.mp3');
 const linked=model.recording(wiki,'Linked song');assert.equal(linked.src,'https://example.org/asset.mp3');assert.equal(linked.sourceTitle,'Audio asset');assert.equal(linked.title,'Last rehearsal');
 assert.equal(model.recording(wiki,'Local only').src,'./practice/take.mp3');
 assert.equal(model.recording(wiki,'Embedded').src,'data:audio/ogg;base64,T2dnUw==');
 assert.equal(model.recording(wiki,'Cycle A'),null);
});

test('saved notation preferences fall back to recordings only after other notation',async()=>{
 const {wiki,model,add}=await fixture();
 add(importedFields());
 add({title:'Mixed','abc-source':'X:1\nK:C\nC4|','repertoire-audio':'./take.mp3'});
 add({title:'Score only','abc-source':'X:1\nK:C\nC4|'});
 add({title:'Recording item','repertoire-kind':'orchestra-item','music-title':'Imported rehearsal'});
 add({title:'Mixed item','repertoire-kind':'orchestra-item','music-title':'Mixed'});
 add({title:'Score item','repertoire-kind':'orchestra-item','music-title':'Score only'});
 add({title:'Set','repertoire-kind':'setlist',list:'["Recording item","Mixed item","Score item"]','repertoire-source-role':'score','repertoire-sheet-format':'pdf','repertoire-overrides':'{}'});
 const songBefore=JSON.stringify(wiki.getTiddler('Mixed').fields),listBefore=JSON.stringify(model.entries(wiki,'Set'));
 assert.equal(model.presentation(wiki,'Set','Recording item').role,'recording');
 assert.equal(model.presentation(wiki,'Set','Recording item').fallbackFrom,'score');
 assert.equal(model.presentation(wiki,'Set','Mixed item').role,'abc');
 model.setPresentation(wiki,'Set','Mixed item','recording');
 assert.equal(model.presentation(wiki,'Set','Mixed item').recording.src,'./take.mp3');
 assert.equal(JSON.parse(wiki.getTiddler('Set').fields['repertoire-overrides'])['Mixed item'].sheetFormat,'recording');
 model.setPresentation(wiki,'Set','Score item','recording');
 const missing=model.presentation(wiki,'Set','Score item');
 assert.equal(missing.missing,true);assert.equal(missing.role,'recording');assert.equal(missing.abc,false);
 assert.equal(JSON.stringify(wiki.getTiddler('Mixed').fields),songBefore);
 assert.equal(JSON.stringify(model.entries(wiki,'Set')),listBefore);
});

test('alternate versions reuse only known Drive links and plain labels',async()=>{
 const {wiki,model,add}=await fixture();
 const text='<section class="olav-drive-versions"><h3>Andre versioner</h3>'+
  '<a href="'+view(OLDER_ID)+'?resourcekey=older-key"><strong>Older &amp; softer</strong></a>'+
  '<a href="'+view(OLDER_ID)+'">Duplicate</a><a href="'+view(DRIVE_ID)+'">Current</a>'+
  '<a href="javascript:alert(1)">No</a><a href="https://example.org/other">No</a></section>';
 add(importedFields({text}));
 const take=model.recording(wiki,'Imported rehearsal');
 assert.equal(take.versions.length,1);assert.equal(take.versions[0].title,'Older & softer');
 assert.equal(take.versions[0].url,view(OLDER_ID)+'?resourcekey=older-key');
 add(importedFields({title:'Original WAV',text:'<p class="olav-drive-alt">Original: <a href="'+view(OLDER_ID)+'">Original.wav</a></p><section class="olav-drive-score"><a href="'+view('unrelated_pdf_fixture_123')+'">Candidate.pdf</a></section>'}));
 const original=model.recording(wiki,'Original WAV');assert.equal(original.versions.length,1);assert.equal(original.versions[0].title,'Original.wav');
});

test('structured alternate recordings survive body replacement and reject unsafe or duplicate links',async()=>{
 const {wiki,model,add}=await fixture();
 add(importedFields({text:'<$huwiki-repertoire-piece/>','repertoire-audio-versions':JSON.stringify([
  {title:'Earlier version',url:view(OLDER_ID)+'?resourcekey=older-key'},
  {title:'Duplicate',url:preview(OLDER_ID)},
  {title:'Current',url:view(DRIVE_ID)},
  {title:'Unsafe',url:'javascript:alert(1)'},
  {title:'Wrong host',url:'https://drive.google.com.evil.example/file/d/'+OLDER_ID+'/view'},
 ])}));
 const take=model.recording(wiki,'Imported rehearsal');assert.equal(take.versions.length,1);assert.equal(take.versions[0].title,'Earlier version');assert.equal(take.versions[0].url,view(OLDER_ID)+'?resourcekey=older-key');
 add(importedFields({title:'Synced take','repertoire-audio':'https://example.org/synced.mp3','repertoire-drive-filename':'Rehearsal · optagelse på delt Drev',text:'<$huwiki-repertoire-piece/>'}));
 const synced=model.recording(wiki,'Synced take');assert.equal(synced.kind,'audio');assert.equal(synced.src,'https://example.org/synced.mp3');assert.equal(synced.versions.length,1);assert.equal(synced.versions[0].title,'Optagelse på Google Drev');assert.equal(synced.versions[0].url,view(DRIVE_ID));
});

async function renderer(){
 const module={};runInNewContext(await readFile(new URL('../plugins/repertoire/src/recording-player.js',import.meta.url),'utf8'),{exports:module});return module;
}
function mediaDocument(protocol='https:'){
 const doc=svgDocument(),create=doc.createElement,calls=[];doc.defaultView.location={protocol};
 doc.createElement=tag=>{const node=create(tag);if(tag==='audio'){
  Object.defineProperty(node,'src',{get(){return node.getAttribute('src')||'';},set(value){node.setAttribute('src',value);}});
  node.pause=()=>calls.push('pause');node.load=()=>calls.push('load');node.play=()=>calls.push('play');
 }return node;};
 return {doc,calls};
}

test('Drive playback mounts one safe preview and unloads it when the view closes',async()=>{
 const module=await renderer(),doc=svgDocument();
 const player=module.mount(doc.body,{title:'Rehearsal',recording:{kind:'drive',id:DRIVE_ID,resourceKey:'0_key',versions:[{title:'Older take',url:view(OLDER_ID)},{title:'Unsafe',url:'javascript:alert(1)'}]}});
 const frame=doc.body.querySelector('iframe');
 assert.equal(frame.src,preview(DRIVE_ID)+'?resourcekey=0_key');assert.equal(frame.getAttribute('referrerpolicy'),'strict-origin-when-cross-origin');
 assert.equal(doc.body.querySelectorAll('iframe').length,1);assert.equal(doc.body.querySelector('audio'),null);
 assert.equal(doc.body.querySelectorAll('.huwrep-recording-versions a').length,1);
 assert.match(doc.body.textContent,/Lyt til optagelsen/);assert.match(doc.body.textContent,/Andre versioner/);assert.equal(doc.body.textContent.includes(DRIVE_ID),false);
 player.destroy();player.destroy();assert.equal(frame.src,'about:blank');assert.equal(doc.body.querySelector('iframe'),null);
 const unsafe=module.mount(doc.body,{recording:{kind:'drive',id:'../../bad',src:'https://example.org/embed'}});
 assert.equal(doc.body.querySelector('iframe'),null);unsafe.destroy();
});

test('native audio has user controls, no autoplay and stops when the view closes',async()=>{
 const module=await renderer(),{doc,calls}=mediaDocument();
 const player=module.mount(doc.body,{title:'Native take',recording:{kind:'audio',src:'https://example.org/take.mp3'}}),audio=doc.body.querySelector('audio');
 assert.equal(audio.controls,true);assert.equal(audio.preload,'none');assert.equal(audio.src,'https://example.org/take.mp3');assert.equal(audio.hasAttribute('autoplay'),false);assert.equal(calls.length,0);
 audio.dispatch('error');assert.equal(doc.body.querySelector('[role=status]').hidden,false);
 player.destroy();player.destroy();assert.deepEqual(calls,['pause','load']);assert.equal(audio.src,'');assert.equal(doc.body.querySelector('audio'),null);
 audio.dispatch('error');assert.deepEqual(calls,['pause','load']);
});

test('downloaded wikis prefer their local file and can fall back to the original audio URL',async()=>{
 const module=await renderer(),{doc,calls}=mediaDocument('file:');
 const player=module.mount(doc.body,{recording:{kind:'audio',src:'https://example.org/take.mp3',localSrc:'./take.mp3'}}),audio=doc.body.querySelector('audio');
 assert.equal(audio.src,'./take.mp3');audio.dispatch('error');assert.equal(audio.src,'https://example.org/take.mp3');assert.deepEqual(calls,['load']);
 assert.equal(doc.body.querySelector('[role=status]').hidden,true);
 audio.dispatch('error');assert.equal(doc.body.querySelector('[role=status]').hidden,false);assert.equal(calls.includes('play'),false);
 player.destroy();assert.deepEqual(calls,['load','pause','load']);
});
