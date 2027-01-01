import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';
const readerControls={specs:{pages:[['1','Én side'],['2','To sider'],['3','Tre sider'],['4','Fire sider'],['stack','Sider'],['flow','Rullende']],zoom:[['width','Tilpas bredde','Fit width'],['100','100 %']]}};

const root=new URL('../plugins/repertoire/src/',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
class Tiddler {constructor(...values){this.fields=Object.assign({},...values.map(value=>value?.fields||value));}}
const $tw={Tiddler,utils:{stringifyList:list=>list.map(title=>/\s/.test(title)?'[['+title+']]':title).join(' ')}};
const driveId='testDriveRecording123456789';
const recordingFields={title:'Cliffs of the Heart','repertoire-drive-id':driveId,'repertoire-drive-filename':'Cliffs of the Heart.mp3',text:'<iframe src="https://drive.google.com/file/d/'+driveId+'/preview"></iframe>'};

async function fixture(records=[recordingFields],{direct=false,role=''}={}){
 const rows=new Map(records.map(fields=>[fields.title,new Tiddler(fields)]));
 const wiki={allTitles:()=>[...rows.keys()],getTiddler:title=>rows.get(title),tiddlerExists:title=>rows.has(title),getCreationFields:()=>({}),
  addTiddler:tiddler=>rows.set(tiddler.fields.title,tiddler),getTiddlerText:(title,fallback='')=>rows.get(title)?.fields.text??fallback,
  getTiddlerList:(title,field='list')=>Array.from(String(rows.get(title)?.fields[field]||'').matchAll(/\[\[([^\]]*)\]\]|([^\s]+)/g),match=>match[1]||match[2])};
 const model={},layout={},surface={},recording={},instrument={},popup={};
 runInNewContext(await read('model.js'),{exports:model,$tw,URL});
 runInNewContext(await read('book-layout.js'),{exports:layout});
 runInNewContext(await read('performance-surface.js'),{exports:surface});
 runInNewContext(await read('recording-player.js'),{exports:recording,URL});
 runInNewContext(await readFile(new URL('../plugins/abc/src/instrument-view.js',import.meta.url),'utf8'),{exports:instrument,require:()=>({language:()=> 'da'})});
 runInNewContext(await readFile(new URL('../plugins/abc/src/popup-behavior.js',import.meta.url),'utf8'),{exports:popup});
 const doc=svgDocument(),win=doc.defaultView;
 Object.assign(win,{location:new URL('https://example.test/musik/'),URL,innerWidth:1180,innerHeight:820,addEventListener(){},removeEventListener(){},Event:class{constructor(type){this.type=type;}}});
 const host=doc.createElement('section');host.className='huwrep-book huwrep-session';doc.body.appendChild(host);
 const originalCreate=doc.createElement;
 doc.createElement=tag=>{const node=originalCreate(tag);if(tag==='audio'){node.pause=()=>{node.paused=true;};node.load=()=>{};}return node;};
 const orchestra=model.orchestra(wiki,'Test orchestra'),items=records.map(record=>model.addItem(wiki,orchestra,record.title).title),set=model.createSetlist(wiki,orchestra,'Practice');model.setEntries(wiki,set,items);
 const scores=[],pdfs=[],module={};function Widget(){}
 function Score(tree){this.title=tree.attributes.tiddler.value;scores.push(this);}
 Score.prototype.render=function(parent){const content=doc.createElement('div');content.className='test-abc-score';content.textContent='Score '+this.title;parent.appendChild(content);this._pager={element:content,info:()=>({count:1,page:1,shown:1}),go(){},next(){},previous(){}};};
 Score.prototype.onDestroy=function(){this.destroyed=true;};
 const pdf={mount(parent,options){const content=doc.createElement('div');content.className='test-pdf-score';content.textContent=options.source;parent.appendChild(content);const pager={element:content,info:()=>({count:1,page:1,shown:1,mode:'single'}),go(){},next(){},previous(){},setSpread(){},destroy(){pager.destroyed=true;content.remove();}};pdfs.push(pager);return pager;}};
 runInNewContext(await read('book-widget.js'),{exports:module,$tw,require(name){
  if(name==='$:/core/modules/widgets/widget.js')return {widget:Widget};
  if(name.endsWith('/model.js'))return model;
  if(name.endsWith('/book-layout.js'))return layout;
  if(name.endsWith('/performance-surface.js'))return surface;
  if(name.endsWith('/recording-player.js'))return recording;
  if(name.endsWith('/instrument-view.js'))return instrument;
  if(name.endsWith('/popup-behavior.js'))return popup;
  if(name.endsWith('/reader-controls.js'))return readerControls;
  if(name.endsWith('/score-widget.js'))return {'huwiki-abc':Score};
  if(name.endsWith('/pdf-score.js'))return pdf;
  if(name.endsWith('/print.js'))return {cueLabel:()=> 'Stiknoder'};
  if(name.endsWith('/live-score.js'))return {apply:(_ABC,source)=>({source})};
  return {};
 }});
 const book=Object.create(module['huwiki-repertoire-book'].prototype);
 Object.assign(book,{wiki,document:doc,_win:win,host,children:[],activeItem:direct?records[0].title:items[0],setlistTitle:set,pieceTitle:direct?records[0].title:'',singleRole:role,
  preference:'single',practiceEnabled:false,practiceMetronome:false,practiceMuteByItem:Object.create(null),practiceOpen:false,_songViews:Object.create(null)});
 return {wiki,model,book,host,doc,rows,items,set,orchestra,scores,pdfs,patch(title,fields){wiki.addTiddler(new Tiddler(wiki.getTiddler(title),fields));}};
}

function visibleText(node){
 if(!node||node.hidden)return '';
 if(node.tagName==='DETAILS'&&!node.open)return visibleText(node.querySelector('summary'));
 return node._text+node.children.map(visibleText).join(' ');
}
function materialOption(host,text){return host.querySelector('.huwrep-book-source').children.find(option=>option.textContent===text);}
function selectMaterial(host,text){
 const option=materialOption(host,text);assert.ok(option,'available source: '+text);
 const menu=host.querySelector('.huwrep-book-source');menu.value=option.value;menu.dispatch('change');
}

test('an existing Drive recording opens in the book without a missing-score or unrelated YouTube prompt',async()=>{
 const f=await fixture(),original=JSON.stringify(f.wiki.getTiddler(recordingFields.title).fields);
 f.book.draw();
 assert.equal(f.book._selectedNotation.role,'recording');
 const frame=f.host.querySelector('iframe');assert.ok(frame,'existing recording is embedded');assert.match(frame.src,new RegExp('^https://drive\\.google\\.com/file/d/'+driveId+'/preview'));
 assert.equal(f.host.querySelector('.huwrep-book-source-unavailable'),null);
 assert.equal(f.host.querySelector('.huwrep-video-play'),null);
 assert.doesNotMatch(visibleText(f.host),/færdigt nodeark|ABC-kilde|ingen afspillelig ABC|Afspil · YouTube/);
 assert.equal(f.book._selectedNotation.role,materialOption(f.host,'Optagelse').value);
 assert.equal(f.scores.length,0,'opening a recording does not create an ABC synthesizer');
 assert.equal(JSON.stringify(f.wiki.getTiddler(recordingFields.title).fields),original,'viewing imported audio never rewrites its saved fields or iframe');
 f.book.onDestroy();assert.equal(frame.src,'about:blank');assert.equal(f.host.querySelector('iframe'),null);
});

test('musicians can switch from notation to their recording and back with one active player',async()=>{
 const record={...recordingFields,'abc-source':'X:1\nT:Cliffs of the Heart\nK:C\nC4|','repertoire-category':'leadsheet'};
 const f=await fixture([record]),original=JSON.stringify(f.wiki.getTiddler(record.title).fields),order=JSON.stringify(f.model.entries(f.wiki,f.set));
 f.book.draw();assert.equal(f.book._selectedNotation.role,'leadsheet','notation remains the initial view when it is available');
 const score=f.book._score;assert.ok(score);assert.equal(f.host.querySelector('iframe'),null);
 assert.equal(f.book._selectedNotation.role,materialOption(f.host,'Noder').value);
 selectMaterial(f.host,'Optagelse');
 assert.equal(score.destroyed,true);assert.equal(f.book._score,null);assert.equal(f.host.querySelector('.test-abc-score'),null);
 const frame=f.host.querySelector('iframe');assert.ok(frame);assert.equal(f.book._selectedNotation.role,materialOption(f.host,'Optagelse').value);
 assert.equal(f.host.querySelectorAll('.huwrep-material-tab').length,0);
 selectMaterial(f.host,'Noder');
 assert.equal(frame.src,'about:blank');assert.equal(f.host.querySelector('iframe'),null);assert.ok(f.book._score);assert.equal(f.scores.filter(item=>!item.destroyed).length,1);
 assert.equal(JSON.stringify(f.wiki.getTiddler(record.title).fields),original);assert.equal(JSON.stringify(f.model.entries(f.wiki,f.set)),order);
 f.book.onDestroy();
});

test('a chord sheet, original PDF and recording stay independently selectable',async()=>{
 const record={...recordingFields,'abc-source':'X:1\nT:Cliffs of the Heart\nK:C\n"C"C4|','repertoire-sheet-format':'chords','repertoire-guitar-pdf':'pdf/cliffs-guitar.pdf'};
 const f=await fixture([record]);f.book.draw();
 const roles=f.host.querySelector('.huwrep-book-source').children.map(option=>option.value);
 assert.ok(roles.includes('chord-stabs'));assert.ok(roles.includes('guitar'));assert.ok(roles.includes('recording'));
 assert.ok(materialOption(f.host,'Akkorder'));
 selectMaterial(f.host,'Optagelse');const frame=f.host.querySelector('iframe');assert.ok(frame);
 f.book.changeItemView('guitar');assert.equal(frame.src,'about:blank');assert.equal(f.book._selectedNotation.role,'guitar');assert.ok(f.host.querySelector('.test-pdf-score'));
 const pager=f.book._pdfPager;selectMaterial(f.host,'Akkorder');assert.equal(pager.destroyed,true);assert.equal(f.book._selectedNotation.role,'chord-stabs');assert.ok(f.host.querySelector('.test-abc-score'));
 f.book.onDestroy();
});

test('next and previous song unload the old recording and preserve the set order',async()=>{
 const second={...recordingFields,title:'Another recording','repertoire-drive-id':'anotherDriveRecording123456789',text:''};
 const f=await fixture([recordingFields,second]),order=JSON.stringify(f.model.entries(f.wiki,f.set));f.book.draw();
 const firstFrame=f.host.querySelector('iframe');assert.equal(f.book.turn(1),true);
 assert.equal(firstFrame.src,'about:blank');assert.equal(f.book.activeItem,f.items[1]);
 const secondFrame=f.host.querySelector('iframe');assert.match(secondFrame.src,/anotherDriveRecording123456789/);
 assert.equal(f.book.turn(-1),true);assert.equal(secondFrame.src,'about:blank');assert.equal(f.book.activeItem,f.items[0]);
 assert.equal(JSON.stringify(f.model.entries(f.wiki,f.set)),order);assert.equal(f.host.querySelectorAll('iframe').length,1);f.book.onDestroy();
});

test('a changed recording is refreshed without leaving the previous player running',async()=>{
 const f=await fixture();f.book.draw();const previous=f.host.querySelector('iframe');
 f.patch(recordingFields.title,{'repertoire-drive-id':'replacementRecording123456789',text:''});
 assert.equal(f.book.refresh({[recordingFields.title]:{modified:true}}),true);
 assert.equal(previous.src,'about:blank');assert.match(f.host.querySelector('iframe').src,/replacementRecording123456789/);f.book.onDestroy();
});

test('a direct song can open its recording without an orchestra-specific copy',async()=>{
 const f=await fixture([{...recordingFields,'abc-source':'X:1\nK:C\nC4|'}],{direct:true,role:'recording'});
 const before=f.rows.size;f.book.draw();assert.equal(f.book._selectedNotation.role,'recording');assert.ok(f.host.querySelector('iframe'));
 assert.equal(f.rows.size,before);assert.equal(f.book.activeItem,recordingFields.title);f.book.onDestroy();
});

test('saving rehearsal notes keeps the active recording mounted and scopes notes to the selected song',async()=>{
 const second={...recordingFields,title:'Another recording','repertoire-drive-id':'anotherDriveRecording123456789',text:''};
 const f=await fixture([recordingFields,second]);f.book.draw();const frame=f.host.querySelector('iframe'),original=JSON.stringify(f.wiki.getTiddler(recordingFields.title).fields);
 const notes=f.host.querySelector('.huwrep-practice-notes textarea');assert.ok(notes,'practice notes are available beside the music');notes.value='Gennemgå slutningen ved næste prøve.';notes.dispatch('input');
 const save=f.host.querySelectorAll('button').find(button=>button.textContent==='Gem noter');assert.ok(save);save.click();
 assert.equal(f.wiki.getTiddler(f.items[0]).fields['repertoire-practice-notes'],notes.value);
 assert.equal(f.host.querySelector('iframe'),frame,'saving notes cannot interrupt the current recording');
 f.book.refresh({[f.items[0]]:{modified:true}});assert.equal(f.host.querySelector('iframe'),frame,'the TiddlyWiki change notification cannot interrupt playback either');
 assert.equal(JSON.stringify(f.wiki.getTiddler(recordingFields.title).fields),original,'notes are separate from the imported audio source');
 f.book.selectItem(f.items[1]);assert.equal(f.host.querySelector('.huwrep-practice-notes textarea').value,'');
 f.book.selectItem(f.items[0]);assert.equal(f.host.querySelector('.huwrep-practice-notes textarea').value,'Gennemgå slutningen ved næste prøve.');f.book.onDestroy();
});

test('unfinished notes survive listening, changing material and visiting another song until saved',async()=>{
 const first={...recordingFields,'abc-source':'X:1\nK:C\nC4|','repertoire-category':'leadsheet'};
 const second={...recordingFields,title:'Another recording','repertoire-drive-id':'anotherDriveRecording123456789',text:''};
 const f=await fixture([first,second]),original=JSON.stringify(f.wiki.getTiddler(first.title).fields);f.book.draw();
 let notes=f.host.querySelector('.huwrep-practice-notes textarea');notes.value='Lyt til overgangen før sidste vers.';notes.dispatch('input');
 selectMaterial(f.host,'Optagelse');
 assert.equal(f.host.querySelector('.huwrep-practice-notes textarea').value,'Lyt til overgangen før sidste vers.','changing to the recording keeps the pending note');
 assert.equal(f.host.querySelector('.huwrep-practice-notes-edit').open,true);assert.match(visibleText(f.host.querySelector('.huwrep-practice-notes')),/Ikke gemt/);
 f.book.selectItem(f.items[1]);notes=f.host.querySelector('.huwrep-practice-notes textarea');assert.equal(notes.value,'');notes.value='Andet nummer: prøv en roligere slutning.';notes.dispatch('input');
 f.book.selectItem(f.items[0]);assert.equal(f.host.querySelector('.huwrep-practice-notes textarea').value,'Lyt til overgangen før sidste vers.','each song retains its own draft');
 selectMaterial(f.host,'Noder');assert.equal(f.host.querySelector('.huwrep-practice-notes textarea').value,'Lyt til overgangen før sidste vers.');
 f.host.querySelectorAll('button').find(button=>button.textContent==='Gem noter').click();
 assert.equal(f.wiki.getTiddler(f.items[0]).fields['repertoire-practice-notes'],'Lyt til overgangen før sidste vers.');
 f.patch(f.items[0],{'repertoire-practice-notes':'Ajourført aftale efter prøven.'});f.book.draw();
 assert.equal(f.host.querySelector('.huwrep-practice-notes textarea').value,'Ajourført aftale efter prøven.','a saved draft no longer overrides subsequent saved notes');
 f.book.selectItem(f.items[1]);assert.equal(f.host.querySelector('.huwrep-practice-notes textarea').value,'Andet nummer: prøv en roligere slutning.','saving one song does not clear another song’s unfinished notes');
 assert.equal(JSON.stringify(f.wiki.getTiddler(first.title).fields),original);f.book.onDestroy();
});

test('reader source and folder switches use temporary state without dirtying saved music or setlists',async()=>{
 const first={...recordingFields,'abc-source':'X:1\nK:C\nC4|','repertoire-category':'leadsheet','repertoire-pdf':'pdf/cliffs.pdf'};
 const second={...recordingFields,title:'Another recording','repertoire-drive-id':'anotherDriveRecording123456789',text:''};
 const f=await fixture([first,second]);
 f.model.setPresentation(f.wiki,f.set,null,'leadsheet');
 const persistent=()=>JSON.stringify([...f.rows.values()].filter(t=>!/^\$:\/(?:state|temp)\//.test(t.fields.title)).map(t=>t.fields));
 const before=persistent(),writes=[],add=f.wiki.addTiddler;f.wiki.addTiddler=t=>{writes.push(t.fields.title);add(t);};
 f.book.draw();f.book.setFullscreen(true);f.book.setFullscreen(false);
 selectMaterial(f.host,'Optagelse');const frame=f.host.querySelector('iframe');
 const stateTitle=f.model.readingPreferenceTitle(f.set);
 assert.match(stateTitle,/^\$:\/temp\/huwiki\/repertoire\//);
 assert.equal(f.book.refresh({[stateTitle]:{modified:true}}),false,'its own state notification does not mount a second player');
 assert.equal(f.host.querySelector('iframe'),frame);
 f.book.selectItem(f.items[1]);f.book.selectItem(f.items[0]);
 assert.equal(f.book._selectedNotation.role,'recording','temporary per-number choices survive navigation');
 f.book.changeItemView('');f.book.changeFolderView('pdf');
 assert.equal(f.book._selectedNotation.role,'pdf');
 assert.equal(f.host.querySelector('.huwrep-book-folder-view').value,'pdf');
 assert.equal(f.host.querySelector('.huwrep-book-source').value,'','following the folder remains visible in the selector');
 f.book.selectItem(f.items[1]);assert.equal(f.book._selectedNotation.role,'recording','a missing folder PDF still falls back to existing audio');
 f.book.selectItem(f.items[0]);assert.equal(f.book._selectedNotation.role,'pdf');
 assert.ok(writes.length>0);assert.ok(writes.every(title=>title.startsWith('$:/temp/')),'browsing creates no saved-content or config writes');
 assert.equal(persistent(),before,'reading never rewrites sources, agreements or saved folder preferences');
 assert.equal(f.wiki.getTiddler(f.set).fields['repertoire-source-role'],'leadsheet');
 f.rows.delete(stateTitle);f.book.refresh({[stateTitle]:{deleted:true}});
 assert.equal(f.book._selectedNotation.role,'leadsheet','a fresh session restores the saved workshop default');f.book.onDestroy();
});

test('explicit workshop preferences and rehearsal notes remain persistent after temporary reading choices',async()=>{
 const f=await fixture([{...recordingFields,'abc-source':'X:1\nK:C\nC4|','repertoire-category':'leadsheet','repertoire-pdf':'pdf/cliffs.pdf'}]);
 f.book.draw();f.book.changeItemView('recording');f.book.changeFolderView('pdf');
 const writes=[],add=f.wiki.addTiddler;f.wiki.addTiddler=t=>{writes.push(t.fields.title);add(t);};
 f.model.setPresentation(f.wiki,f.set,f.items[0],'leadsheet');
 assert.deepEqual(writes.filter(title=>!title.startsWith('$:/temp/')),[f.set]);
 f.book.refresh({[f.set]:{modified:true}});
 assert.equal(f.book._selectedNotation.role,'leadsheet','an explicit workshop edit replaces that item’s temporary preference');
 assert.equal(f.host.querySelector('.huwrep-book-source').value,'leadsheet');
 const saved=JSON.parse(f.wiki.getTiddler(f.set).fields['repertoire-overrides']);assert.equal(saved[f.items[0]].sourceRole,'leadsheet');
 writes.length=0;const notes=f.host.querySelector('.huwrep-practice-notes textarea');notes.value='Aftal tempo ved næste prøve.';notes.dispatch('input');
 assert.equal(writes.length,0,'typing notes is still a draft');
 f.host.querySelectorAll('button').find(button=>button.textContent==='Gem noter').click();
 assert.deepEqual(writes,[f.items[0]]);assert.equal(f.wiki.getTiddler(f.items[0]).fields['repertoire-practice-notes'],notes.value);
 f.book.onDestroy();
});

test('set printing follows temporary displayed notation and uses real scores while listening to a recording',async()=>{
 const f=await fixture([{...recordingFields,'abc-source':'X:1\nK:C\nC4|','repertoire-category':'leadsheet','repertoire-pdf':'pdf/cliffs.pdf'}]);
 const printing={};runInNewContext(await read('print.js'),{exports:printing,$tw,require:name=>name.endsWith('/model.js')?f.model:{}});
 const original=JSON.stringify(f.wiki.getTiddler(f.set).fields);f.book.draw();
 f.book.changeItemView('pdf');assert.equal(printing.printSource(f.wiki,f.set,f.items[0]).pdf,'pdf/cliffs.pdf');
 f.book.changeItemView('leadsheet');assert.equal(printing.printSource(f.wiki,f.set,f.items[0]).format,'abc');
 f.book.changeItemView('recording');const printed=printing.printSource(f.wiki,f.set,f.items[0]);
 assert.equal(printed.format,'abc');assert.equal(printed.sourceTitle,recordingFields.title);
 assert.equal(JSON.stringify(f.wiki.getTiddler(f.set).fields),original);f.book.onDestroy();
});
