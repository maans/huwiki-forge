import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const popupBehavior={};runInNewContext(readFileSync(new URL('../plugins/abc/src/popup-behavior.js',import.meta.url),'utf8'),{exports:popupBehavior});

const exports={};
runInNewContext(readFileSync(new URL('../plugins/repertoire/src/book-widget.js',import.meta.url),'utf8'),{exports,require:()=>({widget:function(){}})});
const allowed=(source,extra={},notation={abc:true})=>exports.singlePartNotation(notation,{'abc-source':source,...extra});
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
  const model={presentation:()=>notation,collections:()=>[],availableViews:()=>[notation],effective:()=>({}),video:()=>({id:''}),orchestras:()=>[]};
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
