import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const payload=JSON.parse(JSON.parse(readFileSync(path.join(root,'plugins/abc/dist/plugin.json'),'utf8')).text).tiddlers;
class Tiddler{constructor(...a){this.fields=Object.assign({},...a.filter(Boolean).map(x=>x.fields||x))}}
const cache={},tw={Tiddler},prefix='$:/plugins/huwiki/abc/';
function load(name){
 if(name==='$:/core/modules/widgets/widget.js')return {widget:function(){}};
 if(['minimal-player.js','tabs.js','loader.js','instrument-view.js','i18n.js'].some(n=>name===prefix+n))return {};
 if(cache[name])return cache[name];
 const local=path.join(root,'plugins/abc/src',name.split('/').at(-1));
 const source=existsSync(local)?readFileSync(local,'utf8'):payload[name].text;
 const module={exports:{}};cache[name]=module.exports;
 runInNewContext(source,{module,exports:module.exports,require:load,console,$tw:tw,setTimeout,clearTimeout});return cache[name]=module.exports;
}
const G=load(prefix+'chord-grips.js'),L=load(prefix+'grip-library.js'),W=load(prefix+'grip-workshop.js');
function fake(){const m=new Map();return {getTiddler:n=>m.get(n),addTiddler:t=>m.set(t.fields.title,t),getCreationFields:()=>({created:'test'}),getModificationFields:()=>({modified:'test'})};}
test('preferred shape is persisted and reused by equivalent capo shape; merge preserves data',()=>{
 const s=L.service(fake()),h=G.parse('C'),p=G.profiles.guitar,a=G.stringGrips(h,p,8);
 assert.equal(a.length,8);assert.equal(new Set(a.map(g=>g.frets.join(','))).size,8);
 s.put({id:'c1',label:'Min C',instrument:'guitar',chord:'C',preferred:true,shape:{frets:[-1,3,2,0,1,0],fingers:['0','3','2','0','1','0']}});
 assert.equal(s.preferred('guitar',G.shift(G.parse('D'),-2)).label,'Min C');
 assert.equal(s.preferred('ukulele',h),null);
 assert.throws(()=>s.put({id:'bad',label:'ugyldig',instrument:'guitar',chord:'C',shape:{frets:[0,0,0,0,0,0]}}));
 assert.equal(s.list().length,1);s.put({id:'c2',label:'Anden C',instrument:'guitar',chord:'C',preferred:true,shape:a[2]});
 assert.equal(s.list().filter(x=>x.preferred).length,1);const fresh=L.service(fake());
 assert.equal(fresh.merge(s.exportData()),2);assert.equal(fresh.merge(s.exportData()),0);
 assert.equal(fresh.preferred('guitar',h).label,'Anden C');
 fresh.remove('c2');assert.equal(fresh.preferred('guitar',h),null);
});
test('piano preference pins a voicing and progression suggestions include dominant',()=>{
 const piano=L.validate('piano','C/E',{bass:40,right:[55,60,64]});
 const pp=G.pianoPlan([G.parse('C'),G.parse('C/E'),G.parse('F')],[null,piano,null]);
 assert.equal(pp[1].bass,40);assert.deepEqual(Array.from(pp[1].right),[55,60,64]);
 assert.ok(L.nextChords('C',false,'C').includes('G7'));assert.ok(!L.nextChords('C',false,'C').includes('C'));
});
test('TAB entries emit real ABC and reject incomplete bars',()=>{
 const abc=W.fromTab('3:0 @2\n2:1 @2\n1:0 @2\n1:3 @2','guitar',2,'Tab');
 assert.match(abc,/K:C\n=A,2 =D2 \^F2 =A2 \|\]/);
 assert.throws(()=>W.fromTab('3:0 @2','guitar',0,'Bad'));
 const g=L.validate('guitar','C',{frets:[-1,3,2,0,1,0]});
 assert.ok(W.fromProgression([{chord:'C',shape:g}],'guitar',2,'Progression').includes('"D"'));
});

test('workshop input errors carry both languages without changing validation',()=>{
 for(const [run,da,en] of [
  [()=>W.fromTab('1:5 @2','guitar',0,'Test'),/otte ottendedele/,/eight eighth notes.*2/],
  [()=>W.fromTab('8:2','guitar',0,'Test'),/Ugyldig streng.*8:2/,/Invalid string.*8:2/],
  [()=>W.fromProgression([],'guitar',0,'Test'),/Vælg mindst/,/Choose at least/],
  [()=>L.validate('guitar','C',{frets:[]}),/Angiv ét bånd/,/Enter one fret/],
  [()=>L.service(fake()).merge('{}'),/Ugyldigt akkordbibliotek/,/Invalid chord library/]
 ]){
  assert.throws(run,e=>da.test(e.message)&&en.test(e.englishMessage));
 }
});
