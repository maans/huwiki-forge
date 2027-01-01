import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const popupBehavior={};runInNewContext(readFileSync(new URL('../plugins/abc/src/popup-behavior.js',import.meta.url),'utf8'),{exports:popupBehavior});

const exports={};
runInNewContext(readFileSync(new URL('../plugins/repertoire/src/book-widget.js',import.meta.url),'utf8'),{exports,require:()=>({widget:function(){}})});
const allowed=(source,extra={},notation={abc:true})=>exports.singlePartNotation(notation,{'abc-source':source,...extra});
test('single-part capo gets a clear part notice but never rewrites concert agreements',()=>{
 const doc=svgDocument(),notice=doc.createElement('div');
 const view={current:()=>({id:'c',semitones:-1,capo:1,transpose:0,tab:'off'})};
 const book=Object.create(exports['huwiki-repertoire-book'].prototype);
 Object.assign(book,{document:doc,_instrumentView:view,_singleNotationBadge:notice});
 book.updateSingleNotationMarker();
 assert.equal(notice.hidden,false);
 assert.match(notice.textContent,/Melodistemme · Capo 1 · Noder ≠ klang · lyd uændret/);
 view.current=()=>({id:'c',semitones:0,capo:0,transpose:0,tab:'off'});
 book.updateSingleNotationMarker();assert.equal(notice.hidden,true);
});

test('PDF playback ABC and videos never grant visible notation tools',()=>{
 for(const notation of [{abc:false,pdf:'score.pdf'},{format:'youtube'}])assert.equal(allowed('K:C\nCDEF|',{},notation),false);
});
test('a single ABC part can use key, capo and TAB, including repeated voice selectors',()=>{
 for(const source of ['K:C\nCDEF|','V:melody\nK:C\n[V:melody] CDEF|\n[V:melody] GABc|','% V:other\nK:C\n[CEG]4|'])assert.equal(allowed(source),true);
});
test('multiple voices and structured ensembles do not receive single-part tools',()=>{
 for(const source of ['V:one\nV:two\nK:C\n[V:one] C4|\n[V:two] E4|','K:C\n[V:one] C4|[V:two] E4|'])assert.equal(allowed(source),false);
 assert.equal(allowed('K:C\nC4|',{'abc-ensemble-data':'score'}),false);
 assert.equal(allowed(''),false);
});
test('the rendered toolbar follows the visible source and both print entries open its preview',()=>{
 for(const [format,source,hasTools] of [['pdf','K:C\nCDEF|',false],['abc','K:C\nCDEF|',true]]){
  const doc=svgDocument(),host=doc.createElement('section');doc.body.appendChild(host);
  const fields={title:'Tune','abc-source':source},notation={abc:format==='abc',format,role:format,sourceTitle:'Tune',label:format,pdf:format==='pdf'?'chart.pdf':''};
  const model={presentation:()=>notation,collections:()=>[],availableViews:()=>[notation],effective:()=>({}),video:()=>({id:''}),driveVideos:()=>[],orchestras:()=>[],readingPreferences:()=>({items:{}}),readingPreferenceTitle:()=>'$:/temp/huwiki/repertoire/presentation/'};
  let mounted=0,printed=0,edited=0;
  const view={mount:()=>{mounted++;return {destroy(){}};},create(){return this;}};
  const wiki={getTiddler:title=>title==='Tune'?{fields}:null,getTiddlerText:(_title,fallback)=>fallback};
  const module={};runInNewContext(readFileSync(new URL('../plugins/repertoire/src/book-widget.js',import.meta.url),'utf8'),{exports:module,require:name=>{
   if(name.endsWith('/popup-behavior.js'))return popupBehavior;
   if(name.endsWith('/model.js'))return model;
   if(name.endsWith('/instrument-view.js'))return view;
   if(name.endsWith('/performance-surface.js'))return {create:()=>({element:doc.createElement('div')})};
   if(name.endsWith('/pdf-score.js'))return {mount:()=>({})};
   if(name.endsWith('/book-layout.js'))return {mode:()=> 'single'};
   if(name.endsWith('/print.js'))return {singlePdf(){printed++;}};
   if(name.endsWith('/reader-controls.js'))return {specs:{pages:[['1','Én side']],zoom:[['width','Tilpas bredde']]}};
   return {widget:function(){}};
  }});
  const book=Object.create(module['huwiki-repertoire-book'].prototype);
  Object.assign(book,{wiki,document:doc,host,pieceTitle:'Tune',activeItem:'Tune',setlistTitle:'',preference:'single',_win:{innerWidth:1000,innerHeight:800},disposeScore(){},updateMode(){},practicePanel:()=>doc.createElement('div'),mountScore(){this._score={openPrintPreview(){printed++;return true;},_reader:{openEditor(){edited++;}}};}});
  book.draw();
  assert.equal(!!host.querySelector('.huwrep-note-settings'),hasTools,format+' toolbar');assert.equal(mounted,hasTools?1:0);
  const edit=host.querySelector('.huwrep-edit-score');assert.equal(!!edit,format==='abc');if(edit){edit.click();assert.equal(edited,1);}
  const print=host.querySelector('.huwrep-print-score');assert.equal(print.getAttribute('aria-label'),'Udskriv');print.click();
  const save=host.querySelector('.huwrep-save-pdf');assert.equal(save.textContent,'Gem PDF');save.click();assert.equal(printed,2);
 }
});

test('Repertoire ABC ⋯ menu offers three presentation modes for a recorded song',()=>{
 const doc=svgDocument(),host=doc.createElement('section');doc.body.appendChild(host);
 const fields={title:'Ring Them Bells','abc-source':'X:1\\nK:E\\n"E"z4|',
  'abc-chords-overview':'yes','repertoire-sheet-format':'lyrics',
  'repertoire-audio-lyrics':'[{"start":0,"end":2,"text":"Ring them bells"}]'};
 const notation={abc:true,format:'abc',role:'abc',sourceTitle:'Ring Them Bells',label:'ABC'};
 const model={presentation:()=>notation,collections:()=>[],availableViews:()=>[notation],effective:()=>({}),video:()=>({id:''}),driveVideos:()=>[],orchestras:()=>[],readingPreferences:()=>({items:{}}),readingPreferenceTitle:()=>'$:/temp/huwiki/repertoire/presentation/'};
 const stored=new Map(),wiki={getTiddler:title=>title==='Ring Them Bells'?{fields}:stored.get(title),
  getTiddlerText:(_title,fallback)=>fallback,addTiddler(t){stored.set(t.fields.title,t);}};
 const module={};
 class Tiddler{constructor(fields){this.fields=fields;}}
 runInNewContext(readFileSync(new URL('../plugins/repertoire/src/book-widget.js',import.meta.url),'utf8'),{$tw:{Tiddler},exports:module,require:name=>{
  if(name.endsWith('/popup-behavior.js'))return popupBehavior;
  if(name.endsWith('/model.js'))return model;
  if(name.endsWith('/instrument-view.js'))return {mount:()=>({destroy(){}})};
  if(name.endsWith('/performance-surface.js'))return {create:()=>({element:doc.createElement('div')})};
  if(name.endsWith('/book-layout.js'))return {mode:()=> 'single'};
  if(name.endsWith('/print.js'))return {};
  if(name.endsWith('/reader-controls.js'))return {specs:{pages:[['1','Én side']],zoom:[['width','Tilpas bredde']]}};
  return {widget:function(){}};
 }});
 const book=Object.create(module['huwiki-repertoire-book'].prototype);
 Object.assign(book,{wiki,document:doc,host,pieceTitle:'Ring Them Bells',activeItem:'Ring Them Bells',
  setlistTitle:'',preference:'single',_songViews:Object.create(null),_win:{innerWidth:1000,innerHeight:800},
  disposeScore(){},updateMode(){},practicePanel:()=>doc.createElement('div'),
  mountScore(){this._score={openPrintPreview(){return true;}};}});
 book.draw();
 const control=host.querySelector('.huwrep-book-song-view');
 assert.ok(control,'presentation control belongs to Repertoire ⋯ settings');
 assert.equal(host.querySelectorAll('.huwrep-book-source').length,0,
  'a single ABC source must not create another Noder · ABC dropdown');
 assert.equal(host.querySelectorAll('.huwrep-book-song-view').length,1,
  'the ⋯ menu needs exactly one song-presentation dropdown');
 assert.deepEqual(Array.from(control.children,x=>x.textContent),
  ['Noder · ABC','Akkordoverblik','Sangtekst + akkorder']);
 control.value='lyrics';control.dispatch('change');
 assert.equal(book._songViews['Ring Them Bells'],'lyrics');
 assert.equal(stored.get('$:/state/huwabc/song-view/Ring Them Bells').fields.text,'lyrics');
 assert.equal(fields['repertoire-audio-lyrics'],'[{"start":0,"end":2,"text":"Ring them bells"}]',
  'view changes do not modify transcription or recording');
});
