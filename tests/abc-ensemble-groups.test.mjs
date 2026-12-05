import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=name=>readFileSync(new URL('../plugins/abc/src/'+name,import.meta.url),'utf8');
const E={};runInNewContext(code('ensemble-engine.js'),{exports:E});
const parts=[['AS1','saxes'],['AS2','saxes'],['TS1','saxes'],['TS2','saxes'],['BS','saxes'],['TP1','trumpets'],['TP2','trumpets'],['TP3','trumpets'],['TP4','trumpets'],['TB1','trombones'],['TB2','trombones'],['TB3','trombones'],['TB4','trombones'],['GTR','rhythm'],['PNO','rhythm'],['BASS','rhythm'],['DR','rhythm']].map(([id,section])=>({id,section,name:id,clef:'treble',key:'C',shift:0,program:0,measures:[{number:9,chords:[],events:[{kind:'rest',beat:0,duration:4,annotations:[]}]}]}));
const score={title:'Group fixture',profile:'san-francisco-68-v1',parts,rehearsals:{}};
const source=selection=>E.generate(score,{selection,from:9,to:9});
const directive=abc=>abc.match(/^%%score (.*)$/m)[1];
const plugin=JSON.parse(readFileSync(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8'));
const module={exports:{}};runInNewContext(JSON.parse(plugin.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text,{module,exports:module.exports});const ABC=module.exports;
test('the full score joins wind barlines inside each section and preserves audio',()=>{
 const abc=source();assert.equal(directive(abc),'[AS1 | AS2 | TS1 | TS2 | BS] [TP1 | TP2 | TP3 | TP4] [TB1 | TB2 | TB3 | TB4] [GTR PNO BASS DR]');
 const tune=ABC.parseOnly(abc)[0],staff=tune.lines.find(line=>line.staff).staff;
 assert.deepEqual(Array.from(staff,s=>s.connectBarLines),['start','continue','continue','continue','end','start','continue','continue','end','start','continue','continue','end',undefined,undefined,undefined,undefined]);
 assert.equal(staff.length,17);assert.equal(staff.filter(s=>s.bracket==='start').length,4);assert.equal(staff.filter(s=>s.bracket==='end').length,4);
 const flat=abc.replace(/^%%score .*$/m,'%%score '+parts.map(p=>p.id).join(' '));
 assert.equal(JSON.stringify(tune.setUpAudio({chordsOff:true})),JSON.stringify(ABC.parseOnly(flat)[0].setUpAudio({chordsOff:true})));
});
test('section, mixed and single-part selections only bracket their visible members',()=>{
 assert.equal(directive(source('saxes')),'[AS1 | AS2 | TS1 | TS2 | BS]');
 assert.equal(directive(source(['AS1','TS2','TP2','TB1','TB4','BASS'])),'[AS1 | TS2] TP2 [TB1 | TB4] BASS');
 assert.equal(directive(source('TS1')),'TS1');
 assert.equal(directive(source('rhythm')),'[GTR PNO BASS DR]');
 const mixed=ABC.parseOnly(source(['AS1','TS2','TP2','TB1','TB4','BASS']))[0].lines.find(line=>line.staff).staff;
 assert.deepEqual(Array.from(mixed,s=>s.connectBarLines),['start','end',undefined,'start','end',undefined]);
 assert.equal(directive(source(['AS1','TP1','GTR'])),'AS1 TP1 GTR');
});
test('flat, bracketed and joined ABC headers preserve saved notes and native edits',()=>{
 for(const format of ['flat','bracketed','joined'])for(const edited of [false,true]){
  const grouped=E.generate(score,{mode:'written'});
  const legacy=format==='flat'?grouped.replace(/^%%score .*$/m,'%%score '+parts.map(p=>p.id).join(' ')):format==='bracketed'?grouped.replace(/^%%score .*$/m,line=>line.replace(/ \| /g,' ')):grouped;
  const saved=legacy+(edited?'\n% native edit':'');
  let reconciled=0;const wiki={getTiddlerText:(_title,fallback)=>_title==='data'?JSON.stringify(score):fallback,addTiddler(){}};
  const exports={};runInNewContext(code('ensemble.js'),{exports,MutationObserver:class{observe(){}disconnect(){}},require:name=>{
   if(name.endsWith('/ensemble-engine.js'))return E;
   if(name.endsWith('/ensemble-edit.js'))return {update(_A,_E,_score,_config,source,baseline){assert.equal(baseline,legacy);assert.equal(source,saved);reconciled++;return {score};},patch:()=>({})};
   if(name.endsWith('/ensemble-reader.js'))return {mount:()=>({destroy(){}})};
   if(name.endsWith('/playback.js'))return {register(){},unregister(){}};
   if(name.endsWith('/keyboard-shortcuts.js'))return {register:()=>()=>{}};
   return {};
  }});
  const result=exports.mount({wiki,_scoreView:{}},{ownerDocument:{body:{}}},{},{fields:{title:'Tune','abc-ensemble-data':'data'}},saved);
  assert.equal(reconciled,edited?1:0);assert.equal(result.acceptsSource(saved),true);result.destroy();
 }
});

test('native edits still address the correct instrument after groups reorder the score',()=>{
 const D={};runInNewContext(code('ensemble-edit.js'),{exports:D});
 const makePart=(id,midi,step)=>({id,name:id,section:'trumpets',clef:'treble',key:'C',shift:0,program:56,measures:Array.from({length:68},(_,i)=>({number:i+1,chords:[],events:[{kind:'note',beat:0,duration:4,midi,step,octave:4,alter:0,annotations:[],effects:[]}]}))});
 const input={title:'Edit order',profile:'san-francisco-68-v1',parts:[makePart('TP1',60,'C'),makePart('TP2',64,'E')],rehearsals:{}};
 const baseline=E.generate(input,{mode:'written'}).replace(/^%%score .*$/m,'%%score [TP2 | TP1]');
 const edited=baseline.replace('C4','D4');assert.notEqual(edited,baseline);
 const result=D.update(ABC,E,input,{selection:'all',mode:'written'},edited,baseline);
 assert.equal(result.score.parts[0].measures[0].events[0].midi,62);assert.equal(result.score.parts[1].measures[0].events[0].midi,64);
 assert.deepEqual(JSON.parse(JSON.stringify(result.changes)),[{part:'TP1',measure:1}]);
});

test('piano returns to treble before the double bar, with unchanged sounding notes',()=>{
 const piano={id:'PNO',section:'rhythm',name:'Piano',clef:'treble',key:'C',shift:0,program:0,
 measures:Array.from({length:5},(_,i)=>({number:i+1,chords:[],events:i===3?[
 {kind:'note',step:'G',octave:2,midi:43,alter:0,accidental:null,beat:0,duration:2,annotations:[]},
 {kind:'rest',beat:2,duration:2,annotations:[]}]:[{kind:'slash',beat:0,duration:4,annotations:[]}]}))};
 const input={title:'Piano boundary',parts:[piano],rehearsals:{5:'A'}};
 for(const mode of ['concert','written'])for(const fixedBars of [false,true])for(const from of [1,4]){
  const abc=E.generate(input,{mode,fixedBars,from,to:5});
  const tune=ABC.parseOnly(abc)[0];
  const events=tune.lines.filter(l=>l.staff).flatMap(l=>l.staff[0].voices[0]);
  const clef=events.findIndex(e=>e.el_type==='clef'&&e.type==='treble');
  const bar=events.findIndex(e=>e.el_type==='bar'&&e.type==='bar_thin_thin');
  assert.ok(clef>=0&&clef<bar,'Treble change precedes the closing double bar');
  assert.equal(events.slice(clef+1,bar).some(e=>e.el_type==='note'),false);
  const old=abc.replace('[K:C clef=treble] ||','|| [K:C clef=treble]');
  assert.equal(JSON.stringify(tune.setUpAudio({chordsOff:true})),JSON.stringify(ABC.parseOnly(old)[0].setUpAudio({chordsOff:true})));
 }
 const excerpt=ABC.parseOnly(E.generate(input,{from:5,to:5}))[0];
 assert.equal(excerpt.lines.find(l=>l.staff).staff[0].clef.type,'treble');
});
