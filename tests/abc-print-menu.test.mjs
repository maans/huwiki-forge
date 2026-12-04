import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../plugins/abc/src/score-widget.js',import.meta.url),'utf8');
const exports={};
runInNewContext(source,{exports,require:title=>title==='$:/core/modules/widgets/widget.js'?{widget:function(){}}:title==='$:/plugins/huwiki/abc/jazz-font.js'?{css:()=>'.font{}'}:{}});
const print=exports['huwiki-abc'].prototype.openPrintPreview;
test('compact ensembles delegate printing to the current session without action buttons',()=>{
 let calls=0;assert.equal(print.call({_minimalPlayer:{openPrintPreview:()=>{calls++;return true;}}}),true);assert.equal(calls,1);
});
test('ordinary compact and full readers print their existing pager',()=>{
 for(const field of ['_minimalPlayer','_pager']){
  let calls=0;const pager={openPrintPreview:css=>{assert.equal(css,'.font{}');calls++;return true;}};
  assert.equal(print.call({[field]:field==='_minimalPlayer'?{pager}:pager}),true);assert.equal(calls,1);
 }
});
test('printing before a score is ready reports false',()=>{
 assert.equal(print.call({}),false);assert.equal(print.call({_minimalPlayer:{pager:null}}),false);
});

test('PDF pages contain folios without technical notation, capo or TAB status',async()=>{
 const drawn=[],pdf={};
 const canvas={getContext:()=>({fillRect(){},fillText:text=>drawn.push(text)}),toDataURL:()=> 'data:image/jpeg;base64,AA=='};
 runInNewContext(readFileSync(new URL('../plugins/abc/src/print-export.js',import.meta.url),'utf8'),{
  exports:pdf,document:{createElement:()=>canvas},atob:s=>Buffer.from(s,'base64').toString('binary')
 });
 await pdf.renderImages([{querySelector:()=>({style:{},querySelectorAll:()=>[]})}],{width:210,height:297,margin:14},
  'C · klingende noder · Noder: A · Klinger: A · Capo fra · Tab fra','',5);
 assert.deepEqual(drawn,['6']);
});
