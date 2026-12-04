import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {patchFinalBars} from '../scripts/abcjs-final-bar-patch.mjs';
const pkg=JSON.parse(await readFile(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8'));
const vendor=JSON.parse(pkg.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text;
// Exercise the actual final-bar layout function shipped in the vendor bundle.
const begin=vendor.indexOf('function(e){var bars=[],edge=-Infinity;');
assert.ok(begin>=0);
const end=vendor.indexOf('}(s.voices)',begin)+1;
const align=runInNewContext('('+vendor.slice(begin,end)+')');
function bar(x,offsets=[0,3],extra=false){
 const children=offsets.map(dx=>({type:'bar',dx,x:x+dx}));
 if(extra)children.push({type:'text',dx:-20,x:x-20});
 return {x,abcelem:{el_type:'bar'},children,setX(value){this.x=value;for(const c of children)c.x=value+c.dx;}};
}
test('All strokes align across every staff, including earlier voices and TS1',()=>{
 for(const positions of [[100,80,120],[120,80,100],[80,120,100]]){
  const bars=positions.map(x=>bar(x,[0,3],true));
  align(bars.map(b=>({children:[b]})));
  for(const b of bars){assert.equal(b.x,120);assert.equal(b.children[0].x,120);assert.equal(b.children[1].x,123);assert.equal(b.children[2].x,100);}
 }
});
test('Repeat dots and thick bars move together; empty and unfinished voices are safe',()=>{
 const thin=bar(80,[0]),double=bar(90),repeat=bar(100,[6,10,18]);
 repeat.children.push({type:'symbol',dx:0,x:100},{type:'symbol',dx:21,x:121});
 align([thin,double,repeat].map(b=>({children:[b]})).concat([{children:[]},{children:[{abcelem:{el_type:'note'}}]}]));
 for(const b of [thin,double,repeat])assert.equal(Math.max(...b.children.filter(c=>c.type==='bar').map(c=>c.x)),118);
 assert.equal(repeat.children.at(-1).x-repeat.children.at(-2).x,21);
});
test('Patch is idempotent and fails on an unknown vendor instead of silently omitting the fix',()=>{
 assert.equal(patchFinalBars(vendor),vendor);
 assert.throws(()=>patchFinalBars('unrecognized source'),/Unrecognized ABCJS/);
});

test('internal section double bars align by musical time despite chord spacing in one voice',()=>{
 const make=(x)=>{const b=bar(x);b.abcelem.type='bar_thin_thin';return b;},bars=[make(100),make(80),make(120)];
 const voices=bars.map((b,i)=>({children:[{abcelem:{el_type:'note'},duration:1},b,{abcelem:{el_type:'note'},duration:1},bar(200)]}));
 align(voices);assert.ok(bars.every(b=>b.x===120));assert.ok(bars.every(b=>b.children[1].x===123));
});
