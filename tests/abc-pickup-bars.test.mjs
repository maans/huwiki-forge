import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
// A pickup comes before bar 1: for the band, in the numbers and when tapping.
const plug=name=>JSON.parse(JSON.parse(fs.readFileSync(new URL(`../plugins/${name}/dist/plugin.json`,import.meta.url))).text).tiddlers;
const all={...plug('abc'),...plug('audiosuite-abc')},cache={},context=vm.createContext({console,setTimeout,clearTimeout});
function load(id){
 if(cache[id])return cache[id];const t=all[id];if(!t)return cache[id]={};
 if(t.type==='application/json')return cache[id]=JSON.parse(t.text);
 const m={exports:{}};cache[id]=m.exports;vm.runInContext('(function(module,exports,require){'+t.text+'\n})',context)(m,m.exports,load);return cache[id]=m.exports;
}
const abc='$:/plugins/huwiki/abc/',ABC=load(abc+'vendor/abcjs.js'),Band=load(abc+'accompaniment.js'),Plan=load(abc+'repeat-plan.js'),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js');
const tune=(meter,pickup,bar,count=16)=>{const names=['Am7','Dm7','G7','C'];return `X:1\nT:Test\nM:${meter}\nL:1/8\nQ:1/4=120\nK:C\n${pickup?pickup+' | ':''}${Array.from({length:count},(_,i)=>`"${names[i%4]}"${bar}`).join(' | ')} |]\n`;};
const starts=(source,style)=>Object.fromEntries(Band.prepare(ABC,ABC.parseOnly(source)[0],source,{enabled:true,style,variation:0},false,{}).parts.map(p=>[p.name,p.notes.map(n=>[n.start,n.pitch%12])]));
for(const [style,meter,bar] of [['bossa','4/4','c8'],['samba','4/4','c8'],['bossa-samba','4/4','c8'],['swing','4/4','c8'],['jazzballad','4/4','c8'],['jazzwaltz','3/4','c6']])
 for(const [pickup,length] of [['G',1/8],['G2',1/4],['E2 F2 G2'.slice(0,meter==='3/4'?5:8),meter==='3/4'?1/2:3/4]])
  test(`${style} begins on bar 1 after a pickup of ${length}`,()=>{
   const plain=starts(tune(meter,'',bar),style),moved=starts(tune(meter,pickup,bar),style);
   assert.deepEqual(Object.keys(moved),Object.keys(plain));
   for(const part of Object.keys(plain)){
    const after=moved[part].filter(n=>n[0]>=length-1e-4).map(n=>n[0]-length),want=plain[part].map(n=>n[0]);
    assert.equal(after.length,want.length,part);after.forEach((t,i)=>assert.ok(Math.abs(t-want[i])<.002,`${part} ${i}: ${t} / ${want[i]}`));
   }
  });
test('only a short first bar is a pickup',()=>{
 const lead=source=>{const plan=Plan.build(ABC,source);assert.equal(Plan.pickup(plan),Align.pickup(plan));return Align.pickup(plan);};
 assert.equal(lead(tune('4/4','G2','c8')),1);assert.equal(lead(tune('4/4','','c8')),0);assert.equal(lead(tune('3/4','z2 z2 G2','c6')),0);
});
