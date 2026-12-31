import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';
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

test('active instrument and capo instructions appear on both printed pages and generated PDF images',async()=>{
 const drawn=[],pdf={},doc=svgDocument(),page=doc.createElement('section'),body=doc.createElement('div');page.appendChild(body);
 const canvas={getContext:()=>({fillRect(){},fillText:(...args)=>drawn.push(args)}),toDataURL:()=> 'data:image/jpeg;base64,AA=='};
 runInNewContext(readFileSync(new URL('../plugins/abc/src/print-export.js',import.meta.url),'utf8'),{exports:pdf,document:{createElement:()=>canvas},atob:s=>Buffer.from(s,'base64').toString('binary')});
 const label='Skrevne stemmer · Guitar: Capo 3 · Trompet: C · klingende noder';
 const caption=pdf.addNotationLabel(page,label);assert.equal(caption.textContent,label);assert.equal(page.firstChild,body,'the caption does not move the score body');
 pdf.addNotationLabel(page,label);assert.equal(page.querySelectorAll('.huwabc-print-instrument').length,1);
 await pdf.renderImages([{querySelector:()=>({style:{},querySelectorAll:()=>[]})}],{width:210,height:297,margin:8},label,'',0);
 assert.deepEqual(drawn.map(call=>call[0]),[label,'1']);assert.equal(drawn[0].length,4,'bound long instructions to the printable page width');
 assert.ok(drawn[0][2]<8*200/25.4,'caption fits in the existing top margin');
 assert.equal(pdf.notationLabel('B♭ · trompet / klarinet · Noder: D · Klinger: C · Capo fra · Tab fra'),'B♭ · trompet / klarinet');
 pdf.addNotationLabel(page,'C · klingende noder · Capo fra · Tab fra');assert.equal(page.querySelectorAll('.huwabc-print-instrument').length,0);
});

test('complete partitures share the repertoire surface without song-name exceptions',()=>{
 for(const title of ['Alone Together','A newly imported score']){
  assert.equal(exports.isPartitur({'abc-source':'X:1\nV:A name="A"\nV:B name="B"\nK:C\n[V:A] C4|\n[V:B] E4|'}),true);
 }
 assert.equal(exports.isPartitur({'abc-source':'X:1\nK:C\nC4|'}),false);
 assert.equal(exports.isPartitur({'abc-ensemble-data':'score data'}),true);
 assert.equal(exports.isPartitur({'abc-source':'X:1\n% [V:other]\nK:C\n"[V:quoted]" C4|'}),false);
});
test('a direct partiture delegates its lifecycle to one shared book',()=>{
 let mounts=0,destroyed=0,refreshed=0,tree,options;
 function Book(t,o){tree=t;options=o;this.domNodes=['book'];this.render=()=>mounts++;this.onDestroy=()=>destroyed++;this.refresh=()=>{refreshed++;return true;};}
 const api={};runInNewContext(source,{exports:api,require:title=>title==='$:/core/modules/widgets/widget.js'?{widget:function(){}}:title==='$:/plugins/huwiki/repertoire/book-widget.js'?{'huwiki-repertoire-book':Book}:title==='$:/plugins/huwiki/abc/song-views.js'?{tagged:()=>[]}:{}});
 const prototype=api['huwiki-abc'].prototype;
 const title='New orchestra score',fields={title,'abc-source':'X:1\nV:A\nV:B\nK:C\n[V:A] C4|\n[V:B] E4|'};
 const widget={wiki:{getTiddler:()=>({fields})},document:{},title,children:[],domNodes:[],
 _scoreView:{minimal:true,embedded:false,range:null,view:'minimal'},getVariable:name=>name==='currentTiddler'?title:'',
 getAttribute:()=>'',computeAttributes:()=>({}),execute(){}};
 prototype.render.call(widget,{},null);
 assert.equal(mounts,1);assert.equal(widget.children.length,1);assert.deepEqual(widget.domNodes,['book']);
 assert.equal(tree.attributes.piece.value,title);assert.equal(tree.attributes.role.value,'abc');assert.equal(options.parentWidget,widget);
 assert.equal(prototype.refresh.call(widget,{[title]:{modified:true}}),true);assert.equal(refreshed,1);
 prototype.onDestroy.call(widget);assert.equal(destroyed,1);assert.equal(widget.children.length,0);
});
