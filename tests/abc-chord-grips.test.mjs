import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const payload=JSON.parse(JSON.parse(readFileSync(path.join(root,'plugins/abc/dist/plugin.json'),'utf8')).text).tiddlers;
const cache={};
function load(name){
 if(cache[name])return cache[name];
 const module={exports:{}};cache[name]=module.exports;
 const local=path.join(root,'plugins/abc/src',name.split('/').at(-1));
 const source=existsSync(local)?readFileSync(local,'utf8'):payload[name].text;
 runInNewContext(source,{module,exports:module.exports,require:load,console,setTimeout,clearTimeout});
 return cache[name]=module.exports;
}
const G=load('$:/plugins/huwiki/abc/chord-grips.js');
const pc=x=>(x+120)%12;
test('all instrument tunings return genuine grips for common harmony',()=>{
 for(const [name,p] of Object.entries(G.profiles)){
  if(!p.tuning)continue;
  for(const chord of ['C','Am','G','D','F','Bb','Bm','D7','Em7','Cmaj7','F#m','G/B']){
   const h=G.parse(chord),g=G.stringGrip(h,p);assert.ok(g,name+' '+chord);
   const pcs=g.pitches.map(pc);assert.ok(h.essential.every(x=>pcs.includes(x)));
   assert.ok(g.pitches.every(x=>h.pcs.includes(pc(x))||pc(x)===h.bass));
   if(h.slash)assert.equal(pc(Math.min(...g.pitches)),h.bass);
  }
 }
});
test('capo shape labels and low movement piano voicings',()=>{
 assert.equal(G.shift(G.parse('D/F#'),-2).name,'C/E');
 const plan=G.pianoPlan(['C','Am','F','G','C/E'].map(G.parse));
 assert.equal(plan.length,5);assert.ok(plan.every(Boolean));assert.equal(pc(plan[4].bass),4);
 assert.ok(plan.slice(1).reduce((a,v,i)=>a+G.distance(plan[i],v),0)<20);
 assert.equal(G.parse('Fine'),null);
});
test('grip module distributed byte for byte',()=>{
 assert.equal(payload['$:/plugins/huwiki/abc/chord-grips.js'].text,readFileSync(path.join(root,'plugins/abc/src/chord-grips.js'),'utf8'));
});
