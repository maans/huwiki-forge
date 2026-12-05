import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
class Tiddler{constructor(...args){this.fields=Object.assign({},...args.map(x=>x?.fields||x));}}
async function fixture(instrument){
 const rows=new Map(),$tw={Tiddler,utils:{stringifyList:list=>list.map(x=>'[['+x+']]').join(' ')}};
 const wiki={allTitles:()=>[...rows.keys()],getTiddler:t=>rows.get(t),tiddlerExists:t=>rows.has(t),getCreationFields:()=>({}),addTiddler:t=>rows.set(t.fields.title,t),getTiddlerText:(t,f='')=>rows.get(t)?.fields.text??f,getTiddlerList:(t,field='list')=>Array.from(String(rows.get(t)?.fields[field]||'').matchAll(/\[\[([^\]]+)\]\]|([^\s]+)/g),m=>m[1]||m[2])};
 const model={},printing={};runInNewContext(await read('plugins/repertoire/src/model.js'),{exports:model,$tw});
 runInNewContext(await read('plugins/repertoire/src/print.js'),{exports:printing,$tw,require:name=>name.endsWith('/instrument-view.js')?instrument:model});
 for(const t of [{title:'Song','repertoire-leadsheet-source':'Song lead','repertoire-guitar-pdf':'song.pdf'},{title:'Song lead','abc-source':'X:1\nK:C\nC4|','repertoire-work-title':'Song'},{title:'PDF only','repertoire-guitar-pdf':'original.pdf'},{title:'Words',text:'A verse and the agreed ending.'},{title:'Image','repertoire-image':'data:image/png;base64,AA=='},{title:'Missing'},{title:'$:/plugins/huwiki/print-article'}])wiki.addTiddler(new Tiddler(t));
 const orch=model.orchestra(wiki,'Helles'),titles=['Song','PDF only','Words','Image'],items=titles.map(t=>model.addItem(wiki,orch,t).title),set=model.createSetlist(wiki,orch,'Mixed');model.setEntries(wiki,set,items);model.setPresentation(wiki,set,null,'leadsheet');model.setPresentation(wiki,set,items[1],'guitar');
 return {rows,wiki,model,printing,orch,items,set,$tw};
}
test('standalone print context offers its full orchestra and can switch back to the current tune',async()=>{
 const f=await fixture(),events=[],pieces=[],widget={wiki:f.wiki,dispatchEvent:e=>events.push(e)};
 const context=f.printing.pieceContext(widget,'Song',c=>pieces.push(c));
 const repertoire=context.choices.find(c=>c.value.startsWith('repertoire:'));
 assert.ok(repertoire);assert.equal(repertoire.label,'Hele repertoiret');
 context.onChange(repertoire.value);assert.equal(events.length,1);
 const event=events[0];assert.equal(event.type,'tm-huwiki-print-article');
 const summary=f.wiki.getTiddler(event.param);assert.equal(summary.fields['repertoire-publication-count'],'4');
 const whole=event.paramObject.printContext;assert.equal(whole.value,repertoire.value);assert.equal(whole.instrumentLabel,'Tonehøjde for hele repertoiret');
 whole.onInstrument('written');assert.equal(events.length,2);
 const sources=JSON.parse(f.wiki.getTiddler(events[1].param).fields['repertoire-publication-sources']);
 assert.equal(sources.Song.notation.scoreMode,'written');
 whole.onChange('piece');assert.equal(pieces.length,1);assert.equal(pieces[0].value,'piece');
});
test('one set hands off its selected ABC, original PDF, words and image in order without changing source records',async()=>{
 const f=await fixture(),before=JSON.stringify([...f.rows.values()].map(t=>t.fields)),events=[];
 const result=f.printing.open(f.wiki,f.set,{dispatchEvent:e=>events.push(e)},{scores:true});
 assert.equal(result.error,undefined);assert.equal(events.length,1);
 assert.deepEqual(Array.from(result.titles).slice(1),['Song','PDF only','Words','Image']);
 const sources=JSON.parse(f.wiki.getTiddler(result.summary).fields['repertoire-publication-sources']);
 assert.equal(sources.Song.format,'abc');assert.equal(sources.Song.sourceTitle,'Song lead');
 assert.equal(sources['PDF only'].pdf,'original.pdf');assert.equal(sources.Words.format,'tiddler');assert.equal(sources.Image.format,'image');
 assert.match(f.wiki.getTiddler(result.summary).fields.text,/Udskriftsudgave/);
 assert.equal(JSON.stringify([...f.rows.values()].filter(t=>!t.fields.title.startsWith('$:/temp/')).map(t=>t.fields)),before);
});
test('missing material blocks a partial PDF and names the missing number',async()=>{
 const f=await fixture(),id=f.model.addItem(f.wiki,f.orch,'Missing').title;f.model.addEntry(f.wiki,f.set,id);
 const result=f.printing.open(f.wiki,f.set,{dispatchEvent(){assert.fail('must not silently omit a song');}},{scores:true});
 assert.match(result.error,/Missing/);assert.match(result.error,/Ingen numre er udeladt/);
});
test('video viewing never replaces printable notation in a set',async()=>{
 const f=await fixture();f.model.setVideo(f.wiki,'Song','https://youtu.be/8UNtQpMMSEM');f.model.setPresentation(f.wiki,f.set,f.items[0],'youtube');
 const source=f.printing.printSource(f.wiki,f.set,f.items[0]);assert.equal(source.format,'abc');assert.equal(source.sourceTitle,'Song lead');
});
test('mixed publication keeps every PDF page, ABC page and text page in one physical PDF',async()=>{
 const js=await read('plugins/print-article/src/startup.js'),start=js.indexOf('async function createPublication('),end=js.indexOf('function buildPreview(',start);
 const pdfStart=js.indexOf('function pdfFromJpegs('),pdfEnd=js.indexOf('function isVisible(',pdfStart);
 const buildPdf=new Function('Blob','TextEncoder',js.slice(pdfStart,pdfEnd)+';return pdfFromJpegs;')(Blob,TextEncoder);
 const image=n=>({data:new Uint8Array([n]),width:100,height:140}),calls=[];
 const make=new Function('renderSelectedChapter','renderPages','pdfFromJpegs','linkAnnotation',js.slice(start,end)+';return createPublication;')(
  async(title,_p,offset)=>{calls.push([title,offset]);return title==='PDF'?{images:[image(1),image(2),image(3)],pages:3}:title==='ABC'?{images:[image(4),image(5)],pages:2}:null;},
  async()=>({images:[image(6)]}),buildPdf,()=>null);
 const result=await make(['PDF','ABC','Text'].map(title=>({kind:'chapter',title,section:{}})),null,[],null,{});
 assert.equal(result.pages,6);assert.deepEqual(result.images.map(x=>x.data[0]),[1,2,3,4,5,6]);
 assert.deepEqual(result.chapterStats.map(x=>x.startPage),[1,4,6]);assert.match(await result.blob.text(),/\/Count 6/);assert.deepEqual(calls,[['PDF',0],['ABC',3],['Text',5]]);
});
test('selected source routing uses the alternative ABC and retains canonical musical agreements',async()=>{
 const js=await read('plugins/print-article/src/startup.js'),start=js.indexOf('async function renderSelectedChapter('),end=js.indexOf('async function createPublication(',start),calls=[];
 const render=new Function('$tw','document','isAbcScoreTitle','renderAbcChapter',js.slice(start,end)+';return renderSelectedChapter;')({modules:{execute:()=>({render:async o=>({images:[],pages:2,source:o.source})})},wiki:{}},{},()=>true,async(...args)=>{calls.push(args);return {pages:1};});
 const sources={Song:{format:'abc',sourceTitle:'Song lead'},Original:{format:'pdf',pdf:'original.pdf'}};
 await render('Song',null,0,false,false,{Song:{key:'Bb',cues:'Last chorus'}},sources);
 assert.equal(calls[0][0],'Song lead');assert.deepEqual(calls[0][5],{'Song lead':{key:'Bb',cues:'Last chorus'}});
 const pdf=await render('Original',null,0,true,false,{},sources);assert.equal(pdf.source,'original.pdf');assert.equal(pdf.needsFacingBlank,true);
});

test('set PDF follows each entry’s capo/key/TAB instead of copying the open reader to every song',async()=>{
 for(const id of ['c','bb','eb','tenor']){
  const instrument={};runInNewContext(await read('plugins/abc/src/instrument-view.js'),{exports:instrument,require:()=>({language:()=> 'da'})});
  instrument.change(id);const state={id,capo:3,tab:'guitar',transpose:2};
  const f=await fixture(instrument),events=[],widget={dispatchEvent:e=>events.push(e)};
  f.model.setNotationSettings(f.wiki,f.set,f.items[0],state);
  widget._instrumentView=instrument.create(state);
  f.wiki.addTiddler(new Tiddler({title:'Another ABC','abc-source':'X:1\nK:C\nC4|'}));
  const another=f.model.addItem(f.wiki,f.orch,'Another ABC').title;f.model.addEntry(f.wiki,f.set,another);
  const result=f.printing.open(f.wiki,f.set,widget,{scores:true,instrumentId:'current'});
  assert.equal(events[0].paramObject.instrumentId,id);
  const sources=JSON.parse(f.wiki.getTiddler(result.summary).fields['repertoire-publication-sources']);
  assert.deepEqual(sources.Song.notation,state);
  assert.deepEqual(sources['Another ABC'].notation,{id,capo:null,tab:null,transpose:0});
  assert.doesNotMatch(f.wiki.getTiddler(result.summary).fields.text,/Nodeindstillinger|Capo 3|klingende noder/);
  assert.deepEqual(state,{id,capo:3,tab:'guitar',transpose:2});
  f.printing.open(f.wiki,f.set,widget,{scores:true,instrumentId:'c'});
  assert.equal(events[1].paramObject.instrumentId,'c');
  assert.equal(JSON.parse(f.wiki.getTiddler(result.summary).fields['repertoire-publication-sources']).Song.notation.capo,3);
 }
});

test('PDF chapters render their own notation even when another live score is already open',async()=>{
 const js=await read('plugins/print-article/src/startup.js'),instrument={};
 runInNewContext(await read('plugins/abc/src/instrument-view.js'),{exports:instrument,require:()=>({language:()=> 'da'})});
 const calls=[],labels=[],holders=[],renderedRoot={querySelectorAll:()=>[{}]},oldLiveRoot={querySelectorAll:()=>[{},{}]};let disposed=0;
 const saved={First:{voiceIds:['alto','tenor'],scoreMode:'written'},Second:{voiceIds:['bass'],scoreMode:'written'},Hidden:{voiceIds:[],scoreMode:'concert'}};
 const modules={instrument,selection:{resolve:(_wiki,title)=>saved[title]||null},page:{geometry:()=>({name:'A4'}),safeClone:page=>page},jazz:{css:()=>''},pdf:{renderImages:async(pages,geom,label)=>{labels.push(label);return [{label}];}}};
 const $tw={wiki:{getTiddler:()=>({fields:{}}),parseText:(type,text)=>text,makeWidget:(parser,options)=>{
  calls.push({parser,options});return {render(holder){holder.root=renderedRoot;},onDestroy(){disposed++;}};
 }}};
 const E=()=>{const holder={style:{},remove(){this.removed=true;}};holders.push(holder);return holder;};
 const start=js.indexOf('async function renderAbcChapter('),end=js.indexOf('async function renderSelectedChapter(',start);
 const render=new Function('$tw','document','abcExportModules','findFrame','liveScoreRoot','E','attachScoreAgreements','language','publicationText',js.slice(start,end)+';return renderAbcChapter;')($tw,{body:{appendChild(){}}},()=>modules,()=>({old:true}),scope=>scope.old?oldLiveRoot:scope.root,E,()=>{},()=>'da',{da:{noVisibleParts:'Ingen synlige stemmer i '}});
 await render('First',null,0,false,false,{First:{key:'Gm',tempo:'1/4=110'}}, {id:'c',capo:3,transpose:2,tab:'guitar'});
 await render('Second',null,1,false,false,{}, {id:'c',capo:null,transpose:0,tab:null,scoreMode:'concert'});
 await render('Third',null,2,false,false,{},undefined);
 await assert.rejects(render('Hidden',null,0,false,true),/Ingen synlige stemmer i Hidden/);
 assert.deepEqual(calls.map(call=>call.options.variables['huwabc-print-voices']),['["alto","tenor"]','["bass"]','']);
 assert.deepEqual(calls.map(call=>call.options.variables['huwabc-score-mode']),['written','concert','concert']);
 assert.equal(calls.length,3);calls.forEach(call=>assert.match(call.parser,/view="full" preview="yes"/));
 assert.equal(JSON.parse(calls[0].options.variables['huwabc-notation-settings']).capo,3);
 assert.deepEqual(JSON.parse(calls[0].options.variables['huwabc-repertoire-agreement']),{key:'Gm',tempo:'1/4=110'});
 assert.equal(JSON.parse(calls[1].options.variables['huwabc-notation-settings']).capo,null);
 assert.match(labels[0],/Capo 3/);assert.doesNotMatch(labels[1],/Capo/);
 assert.equal(disposed,3);assert.ok(holders.every(holder=>holder.removed));assert.equal(instrument.current().capo,null);
});

test('per-song print layout is isolated, compact for large ensembles and physically fits its requested page groups',async()=>{
 const layout={},page={};
 runInNewContext(await read('plugins/abc/src/sheet-layout.js'),{exports:layout,require:()=>({dictionary:{}})});
 runInNewContext(await read('plugins/abc/src/page-view.js'),{exports:page,require:()=>({})});
 const original={'abc-ensemble-data':'{}','abc-bars-per-line':'4'};
 const compact=layout.printFields(original);assert.equal(compact['abc-bars-per-line'],'8');assert.equal(compact['abc-lines-per-page'],'1');
 assert.equal(original['abc-bars-per-line'],'4');assert.equal(original['abc-print-bars-per-line'],undefined);
 const fields=layout.printFields({'abc-print-bars-per-line':'4','abc-print-bars-per-page':'8'});
 assert.equal(layout.printFields({'abc-print-bars-per-line':'3','abc-print-bars-per-page':'9'})['abc-lines-per-page'],'3');
 const geometry=page.geometry(fields),items=Array.from({length:5},()=>({system:true,height:1}));
 const pages=page.pack(items,geometry);
 assert.deepEqual(Array.from(pages,p=>p.systems),[2,2,1]);
 assert.ok(pages.every(p=>p.height*p.scale<=geometry.capacity+1e-8));
 assert.equal(layout.printFields({'abc-print-bars-per-line':'8','abc-print-bars-per-page':'0'})['abc-lines-per-page'],'0');
});

test('written score printing selects each instrument’s own key instead of a uniform Bb/Eb shift',async()=>{
 const instrument={};runInNewContext(await read('plugins/abc/src/instrument-view.js'),{exports:instrument,require:()=>({language:()=> 'da'})});
 const f=await fixture(instrument),events=[];
 const result=f.printing.open(f.wiki,f.set,{dispatchEvent:e=>events.push(e)},{scores:true,instrumentId:'written'});
 const sources=JSON.parse(f.wiki.getTiddler(result.summary).fields['repertoire-publication-sources']);
 assert.equal(sources.Song.notation.id,'c');assert.equal(sources.Song.notation.scoreMode,'written');
 assert.equal(events[0].paramObject.instrumentId,'written');
});

