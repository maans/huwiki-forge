import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const code=name=>readFileSync(new URL('../plugins/abc/src/'+name+'.js',import.meta.url),'utf8');
const json=value=>JSON.parse(JSON.stringify(value));
function fixture(store=new Map()){
 const window={location:{pathname:'/wiki/silba/'},localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)}};
 const instrument={},api={},groups={};
 runInNewContext(code('instrument-view'),{exports:instrument,require:()=>({language:()=> 'da'})});
 runInNewContext(code('part-notation'),{exports:api,window,require:()=>instrument});
 runInNewContext(code('staff-groups'),{exports:groups});
 return {api,window,wiki:{},store,groups,instrument};
}

test('one instrument remembers its notation after closing and reloading the same score',()=>{
 const f=fixture();f.api.save(f.wiki,'Cupria','G',{id:'source',capo:3,transpose:0});
 f.api.save(f.wiki,'Cupria','S',{id:'bbwind',capo:0,transpose:0});
 const reopen=fixture(f.store);reopen.window.location.pathname='/wiki/silba/index.html';
 assert.deepEqual(json(reopen.api.read(reopen.wiki,'Cupria')),{G:{id:'source',capo:3,transpose:0},S:{id:'bbwind',capo:0,transpose:0}});
 assert.deepEqual(json(reopen.api.read(reopen.wiki,'Other tune')),{});
 reopen.window.location.pathname='/wiki/bjarke/';assert.deepEqual(json(reopen.api.read(reopen.wiki,'Cupria')),{});
 assert.equal([...f.store.keys()].some(key=>key.includes('score-view')),false,'notation is independent of visibility and practice selection');
});

test('an instrument unit keeps all its piano staves together without configuring other voices',()=>{
 const f=fixture(),source='X:1\n%%score S {R | L} B\nV:S name="Sax"\nV:R name="Klaver"\nV:L clef=bass\nV:B name="Bas"\nK:C\n[V:S]C|[V:R]D|[V:L]E|[V:B]F|';
 const units=f.groups.parse(source).units,preferences=f.api.save(f.wiki,'Tune','R',{id:'source',capo:2,transpose:1});
 assert.deepEqual(json(f.api.voiceMap(units,preferences)),{R:{id:'source',capo:2,transpose:1},L:{id:'source',capo:2,transpose:1}});
 const rows=json(f.api.rows(units,preferences));
 assert.deepEqual(rows.map(row=>row.key),['part:S','part:R','part:B']);
 assert.deepEqual(rows[0].value,{id:'source',capo:0,transpose:0});
 assert.match(f.api.description(units,preferences),/Klaver: Capo 2 · \+1 halvtoner/);
 const markers=json(f.api.indicators(units,preferences));
 assert.equal(markers.length,1);
 assert.match(markers[0].label,/Klaver · Capo 2.*Noder ≠ klang · lyd uændret/);
 const reordered=[units[2],units[0],units[1]];
 assert.deepEqual(json(f.api.voiceMap(reordered,preferences)),json(f.api.voiceMap(units,preferences)),'group reordering cannot attach settings to another part');
});

test('resetting one instrument leaves the other instrument settings intact',()=>{
 const f=fixture();f.api.save(f.wiki,'Tune','G',{id:'source',capo:4});f.api.save(f.wiki,'Tune','S',{id:'tenor'});
 f.api.save(f.wiki,'Tune','G',{id:'source',capo:0,transpose:0});
 assert.deepEqual(json(f.api.read(f.wiki,'Tune')),{S:{id:'tenor',capo:0,transpose:0}});
 f.api.save(f.wiki,'Tune','S',{});assert.equal(f.store.size,0);
 for(const value of [{id:'constructor',capo:-1,transpose:12},{id:'missing',capo:NaN,transpose:'2'}])assert.deepEqual(json(f.api.clean(value)),{id:'source',capo:0,transpose:0});
});

test('only explicit percussion declarations disable instrument transposition controls',()=>{
 const f=fixture(),units=[{id:'D',name:'Kit',program:128},{id:'P',name:'Slagtøj as a label',voices:['P']},{id:'Q',name:'Other',voices:['Q']}];
 const rows=json(f.api.rows(units,{},'V:P name="Slagtøj as a label" clef=treble\nV:Q name="Other" clef=perc'));
 assert.equal(rows[0].disabled,true);assert.equal(rows[1].disabled,undefined);assert.equal(rows[2].disabled,true);
 assert.equal(rows[2].hint,'Slagtøj · ingen transponering');
});

test('blocked storage keeps closed-score preferences within the open wiki and supports resetting',()=>{
 const f=fixture();f.window.localStorage={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}};
 f.api.save(f.wiki,'Tune','__single',{id:'c',capo:2,transpose:-1});
 assert.deepEqual(json(f.api.read(f.wiki,'Tune')),{__single:{id:'c',capo:2,transpose:-1}});
 assert.deepEqual(json(f.api.read({},'Tune')),{});
 f.api.save(f.wiki,'Tune','__single',{});assert.deepEqual(json(f.api.read(f.wiki,'Tune')),{});
});

test('changing one shared-reader instrument projects notation without rebuilding the audio player',()=>{
 const f=fixture(),doc=svgDocument(),host=doc.createElement('section');doc.body.appendChild(host);
 Object.assign(doc.defaultView,{innerWidth:1000,MutationObserver:class{observe(){}disconnect(){}}});
 const fields={title:'Two parts','abc-source':'X:1\nM:4/4\nL:1/4\nV:G name="Guitar"\nV:F name="Fløjte"\nK:C\n[V:G]C4|\n[V:F]E4|'};
 Object.assign(f.wiki,{getTiddler:()=>({fields}),getTiddlerText:(_title,fallback)=>fallback});
 const el=(tag,parent)=>{const node=doc.createElement(tag);parent?.appendChild(node);return node;};
 const controls={create(parent){const toolbar=el('div',parent),controls=el('div',toolbar),options=el('div',toolbar),pageTools=el('div',controls);
  return {toolbar,controls,options,pageTools,specs:{pages:[['1','Én side'],['2','To sider']],zoom:[['width','Bredde']]},
   choice(label,items,parent=controls){const select=el('select',parent);select.setAttribute('aria-label',label);for(const [value,text]of items){const option=el('option',select);option.value=value;option.textContent=text;}return select;},
   button(label,parent,handler){const button=el('button',parent);button.textContent=label;button.addEventListener('click',handler);return button;},finish(){}};},bind:()=>()=>{}};
 const visibility={};runInNewContext(code('mixer-visibility'),{exports:visibility});
 let options,mounts=0,updates=0;const projections=[],events=[],prepared=[];
 const player={pager:{element:host,info:()=>({count:1,page:1,shown:1}),setView(){},setZoom(){}},update(){updates++;},setScoreView(value){projections.push(value);},refreshScoreView(){},destroy(){},openMixer(){}};
 const deps={'reader-controls.js':controls,'staff-groups.js':f.groups,'score-parts.js':{select:(raw,ids)=>f.groups.project(raw,ids),notation(_ABC,source,_mode,views){prepared.push(views&&json(views));return source+(views?'\n% projected notation':'');}},'mixer-visibility.js':visibility,
  'print-selection.js':{read:()=>null,save(){}},'part-notation.js':f.api,'instrument-view.js':f.instrument,'minimal-player.js':{mount(_host,value){options=value;mounts++;return player;}},'repeat-plan.js':{collect:()=>({voices:[{measures:[{}]}]})},'fullscreen.js':{mount:()=>({enter(){},exit(){},destroy(){}})}};
 const reader={};runInNewContext(code('score-reader'),{exports:reader,require:id=>deps[id.split('/').at(-1)]||{}});
 const widget={wiki:f.wiki,_scoreView:{embedded:true},dispatchEvent:e=>events.push(e)};
 const session=reader.mount(widget,host,{parseOnly:()=>[{}]},{fields},fields['abc-source']);
 assert.equal(mounts,1);const audioSource=options.source;
 assert.equal(options.instrumentView.current().tab,null,'a fresh reader inherits the saved TAB choice');
 assert.equal(options.instrumentView.current().capo,null,'the reader must not override a stored TAB capo with zero');
 const inline=host.querySelector('.huwabc-single-notation-button');
 assert.ok(inline,'the score has a direct notation menu for a single visible part');
 assert.equal(inline.hidden,true,'the multi-part score keeps settings in the mixer');
 options.cycleScoreView('part:G');
 assert.equal(inline.hidden,false,'soloing a part in the mixer reveals ♯ at the score');
 inline.click();
 const inlineCapo=host.querySelector('.huwabc-single-notation-capo');
 assert.ok(inlineCapo);inlineCapo.value='2';inlineCapo.dispatch('change');
 assert.equal(f.api.read(f.wiki,fields.title).G.capo,2,'inline capo uses the existing per-part mixer storage');
 const notice=host.querySelector('.huwabc-notation-badges');
 assert.equal(notice.hidden,false);assert.match(notice.textContent,/Guitar · Capo 2/);assert.match(notice.querySelector('.huwabc-notation-badge').title,/Noder ≠ klang/);
 options.cycleScoreView('part:G');
 assert.equal(inline.hidden,false,'hiding the first part leaves the second as a solo');
 options.cycleScoreView('part:G');
 assert.equal(inline.hidden,true,'restoring multiple visible parts hides the inline notation menu');
 assert.match(notice.textContent,/Guitar · Capo 2/,'the marker identifies its own part in a multi-part score');
 options.cycleScoreView('part:G');
 assert.equal(inline.hidden,false);
 assert.deepEqual(json(options.getInstrumentViews()).map(row=>row.key),['part:G','part:F'],'hidden instruments retain their own settings rows');
 options.onInstrumentViewChange('part:G',{id:'source',capo:3,transpose:0});
 assert.equal(mounts,1);assert.equal(updates,0,'notation changes never rebuild or invalidate the sounding player');
 assert.equal(options.source,audioSource);assert.ok(projections.at(-1).source.endsWith('% projected notation'));
 assert.deepEqual(prepared.at(-1),{G:{id:'source',capo:3,transpose:0}});
 assert.deepEqual(json(f.api.read(f.wiki,fields.title)),{G:{id:'source',capo:3,transpose:0}});
 assert.ok([...host.querySelectorAll('[role=status]')].some(n=>/Individuel nodevisning/.test(n.textContent)));
 options.onEditScore();assert.equal(events[0].param,fields.title);
 assert.equal(fields['abc-source'].includes('projected'),false);session.destroy();
});

test('closed structured-score printing applies the saved guitar view while retaining other parts and sound',()=>{
 const f=fixture(),plugin=JSON.parse(readFileSync(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8')),packed=JSON.parse(plugin.text).tiddlers;
 const vendor={exports:{}},transpose={},parts={},engine={},ensemble={};
 runInNewContext(packed['$:/plugins/huwiki/abc/vendor/abcjs.js'].text,{module:vendor,exports:vendor.exports});const ABC=vendor.exports;
 runInNewContext(packed['$:/plugins/huwiki/abc/transpose.js'].text,{exports:transpose});
 const dependencies={'staff-groups.js':f.groups,'instrument-view.js':f.instrument,'transpose.js':transpose,'part-notation.js':f.api,'score-parts.js':parts,'ensemble-engine.js':engine};
 const require=id=>dependencies[id.split('/').at(-1)]||{};
 runInNewContext(code('score-parts'),{exports:parts,require});runInNewContext(code('ensemble-engine'),{exports:engine});
 runInNewContext(code('ensemble'),{exports:ensemble,require});
 const part=(id,name,step,midi,shift=0,key='C')=>({id,name,section:id==='TP1'?'trumpets':'rhythm',clef:'treble',key,shift,program:id==='GTR'?24:id==='TP1'?56:0,
  measures:Array.from({length:68},(_,i)=>({number:i+1,chords:id==='GTR'?[{beat:0,name:'C'}]:[],events:[{kind:'note',step,octave:4,midi,alter:0,accidental:null,beat:0,duration:4,annotations:[],effects:[]}]}))});
 const score={title:'Print parts',profile:'san-francisco-68-v1',parts:[part('TP1','Trumpet','D',60,-2,'D'),part('GTR','Guitar','C',48),part('PNO','Piano','E',64)],rehearsals:{}};
 const canonical=engine.generate(score,{mode:'written'}),fields={title:score.title,'abc-source':canonical,'abc-ensemble-data':'inline','abc-ensemble-data-inline':JSON.stringify(score)};
 f.wiki.getTiddlerText=(_title,fallback)=>fallback;f.wiki.getTiddler=()=>({fields});
 const audio=source=>JSON.stringify(ABC.parseOnly(source)[0].setUpAudio({chordsOff:true}),(k,v)=>['startChar','endChar'].includes(k)?undefined:v);
 const staff=source=>ABC.parseOnly(source)[0].lines.filter(line=>line.staff).map(line=>line.staff.map(s=>s.voices.flat().filter(e=>e.el_type==='note').map(e=>({pitches:e.pitches?.map(p=>p.pitch),chords:e.chord?.filter(c=>c.position==='default').map(c=>c.name)}))));
 const baseline=ensemble.printSource(ABC,f.wiki,{fields},canonical,'concert',['GTR','PNO']);
 f.api.save(f.wiki,score.title,'GTR',{id:'source',capo:2,transpose:0});
 const printed=ensemble.printSource(ABC,f.wiki,{fields},canonical,'concert',['GTR','PNO']);
 assert.equal(audio(printed),audio(baseline),'closed print preserves all sounding pitches, rhythms and instruments');
 assert.notDeepEqual(staff(printed).map(line=>line[0]),staff(baseline).map(line=>line[0]));
 assert.deepEqual(staff(printed).map(line=>line[1]),staff(baseline).map(line=>line[1]),'piano notes and chord symbols remain unchanged');
 const writtenBefore=ensemble.printSource(ABC,f.wiki,{fields},canonical,'written',['TP1','PNO']);
 f.api.save(f.wiki,score.title,'TP1',{id:'c',capo:0,transpose:0});
 const writtenAfter=ensemble.printSource(ABC,f.wiki,{fields},canonical,'written',['TP1','PNO']);
 assert.equal(audio(writtenAfter),audio(writtenBefore));
 assert.notDeepEqual(staff(writtenAfter).map(line=>line[0]),staff(writtenBefore).map(line=>line[0]));
 assert.deepEqual(staff(writtenAfter).map(line=>line[1]),staff(writtenBefore).map(line=>line[1]));
 assert.equal(fields['abc-source'],canonical,'the canonical ABC never receives display preferences');
});
