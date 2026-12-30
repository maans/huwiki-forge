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
   const pcs=g.pitches.map(pc);
   // Banjo players leave the third out of D7.
   if(name+chord!=='banjoD7')assert.ok(h.essential.every(x=>pcs.includes(x)),name+' '+chord);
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

const frets=(id,chord)=>G.stringGrip(G.parse(chord),G.profiles[id]).frets.map(f=>f<0?'x':f).join('');
test('the first grip is the one players normally use',()=>{
 const usual={guitar:{C:'x32010',D:'xx0232',E:'022100',F:'133211',G:'320003',A:'x02220',Am:'x02210',Em:'022000',Dm:'xx0231',E7:'020100',A7:'x02020',B7:'x21202','C#7':'x4342x','Db7':'x4342x','F#m7':'242222','A#dim':'x1232x','Bbdim':'x1232x','G/B':null},
  ukulele:{C:'0003',F:'2010',Am:'2000',G:'0232',G7:'0212'},ukuleleLow:{C:'0003',G7:'0212'},
  mandolin:{G:'0023',C:'0230',D:'2002',Em:'0220',Am:'2230',G7:'0021',D7:'2032'},tenorCGDA:{C:'0023',F:'0230',G:'2002',Am:'0220'},
  banjo:{G:'00000',C:'02012',F:'x3213',D:'x0234',Em:'02002',D7:'x0210',G7:'00003'},charango:{C:'00030',F:'20101',D:'22202',G:'02323',Am:'20000'}};
 for(const [id,list] of Object.entries(usual))for(const [chord,shape] of Object.entries(list))if(shape)assert.equal(frets(id,chord),shape,id+' '+chord);
});
test('every grip in the library is made of the notes of its chord',()=>{
 const roots=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];let seen=0;
 for(const [id,p] of Object.entries(G.profiles)){
  if(!p.tuning)continue;
  for(const r of roots)for(const q of ['','m','7','m7','maj7','6','m6','dim','dim7','aug','sus2','sus4','7sus4','9','m9','maj9','m7b5','add9']){
   const h=G.parse(r+q);for(const g of G.standardGrips(h,p)){
    seen++;assert.equal(g.frets.length,p.tuning.length);assert.ok(g.pitches.every(x=>h.pcs.includes(pc(x))),id+' '+r+q+' '+g.frets);
    const played=g.frets.filter(f=>f>0);if(played.length)assert.ok(Math.min(...played)>=g.base,id+' '+r+q);
   }
   // Some charango chords need five fingers in this shape and are worked out instead.
   if(['','m','7'].includes(q)&&id!=='charango')assert.ok(G.standardGrips(h,p).length,id+' has '+r+q);
  }
 }
 assert.ok(seen>3000,String(seen));
});
test('a chord keeps its written name, and the piano begins in root position',()=>{
 assert.equal(G.shift(G.parse('A#dim'),0).name,'A#dim');
 for(const chord of ['C','Am','G7','F#m7','Bbdim']){const h=G.parse(chord),g=G.pianoRoot(h);assert.equal(pc(g.right[0]),h.root,chord);assert.equal(pc(g.bass),h.root);}
 const notes=c=>{const h=G.parse(c);return h.pcs.map(p=>G.spell(h,p)).join(' ');};
 assert.equal(notes('E7'),'E G# B D');assert.equal(notes('Cm'),'C Eb G');assert.equal(notes('F#m7'),'F# A C# E');assert.equal(notes('Bb7'),'Bb D F Ab');assert.equal(notes('Caug'),'C E G#');
 const source=readFileSync(path.join(root,'plugins/abc/src/standard-grips.js'),'utf8');assert.match(source,/chords-db[\s\S]*MIT License[\s\S]*David Rubert/);
});
