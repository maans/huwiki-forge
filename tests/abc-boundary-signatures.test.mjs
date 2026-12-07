import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const api={};runInNewContext(readFileSync(new URL('../plugins/abc/src/engraving-rules.js',import.meta.url),'utf8'),{exports:api,require:()=>({scan:()=>[]})});
function fixture(){const clef={type:'treble',verticalPos:0,clefPos:4},key={root:'C',mode:'',acc:'',accidentals:[]};return {lines:[{staff:[{voices:[[{el_type:'note',duration:1},{el_type:'bar',type:'bar_thin_thin'},{...clef,el_type:'clef',startChar:40,endChar:50},{...key,el_type:'key',startChar:40,endChar:50}]]}]},{staff:[{clef,key,voices:[[{el_type:'note',duration:1},{el_type:'bar',type:'bar_thin'}]]}]}]};}
test('a following header owns its repeated boundary clef and key; closing double bar stays last',()=>{const t=fixture(),header=JSON.stringify(t.lines[1].staff[0]);api.prepare(t,{'abc-parts-new-line':'no'});assert.equal(t.lines[0].staff[0].voices[0].length,2);assert.equal(t.lines[0].staff[0].voices[0].at(-1).type,'bar_thin_thin');assert.equal(JSON.stringify(t.lines[1].staff[0]),header);api.prepare(t);assert.equal(t.lines[0].staff[0].voices[0].length,2);});
test('unmatched signatures and in-measure changes are retained',()=>{const t=fixture();t.lines[1].staff[0].clef.type='bass';api.prepare(t,{'abc-parts-new-line':'no'});assert.equal(t.lines[0].staff[0].voices[0].length,4);const x=fixture();x.lines[0].staff[0].voices[0].splice(1,0,{el_type:'clef',type:'bass'});api.prepare(x,{'abc-parts-new-line':'no'});assert.equal(x.lines[0].staff[0].voices[0][1].type,'bass');});

test('spacing and grace anchors take no musical time; invisible timed rests keep their duration',()=>{
 const spacer={el_type:'note',rest:{type:'spacer'},duration:.25},grace={el_type:'note',rest:{type:'spacer'},duration:.125,gracenotes:[{pitch:3,duration:.125}]},timed={el_type:'note',rest:{type:'invisible'},duration:.25};
 const t={lines:[{staff:[{voices:[[spacer,grace,timed,{el_type:'bar',type:'bar_thin'}]]}]}]};
 api.prepare(t,{'abc-parts-new-line':'no'});
 assert.equal(spacer.duration,0);assert.equal(grace.duration,0);assert.equal(grace.gracenotes.length,1);assert.equal(timed.duration,.25);
});

test('wrapped notation does not accumulate identical key-signature sharps',()=>{
 const sig=[{note:'f',acc:'sharp'},{note:'c',acc:'sharp'},{note:'g',acc:'sharp'},{note:'d',acc:'sharp'}];
 const repeated=sig.concat(sig,sig).map(a=>({...a}));
 const tune={lines:[{staff:[{key:{root:'E',acc:'',mode:'',accidentals:repeated},voices:[[{el_type:'note',duration:1},{el_type:'bar',type:'bar_thin'}]]}]}]};
 api.prepare(tune,{'abc-parts-new-line':'no'});
 assert.deepEqual(Array.from(tune.lines[0].staff[0].key.accidentals,a=>a.note),['f','c','g','d']);
 const genuine={root:'C',acc:'',mode:'',accidentals:[{note:'f',acc:'dblsharp'},{note:'g',acc:'sharp'}]};
 const special={lines:[{staff:[{key:genuine,voices:[[{el_type:'note',duration:1}]]}]}]};
 api.prepare(special,{'abc-parts-new-line':'no'});
 assert.equal(special.lines[0].staff[0].key.accidentals[0].acc,'dblsharp');
});
