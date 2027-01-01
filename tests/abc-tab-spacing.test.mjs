import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {runInNewContext} from 'node:vm';
const t=JSON.parse(JSON.parse(await readFile(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8')).text).tiddlers,P='$:/plugins/huwiki/abc/';
test('a system is as tall as its TAB, also with a tuplet under the notes',()=>{
 assert.match(t[P+'vendor/abcjs.js'].text,/g\.height\+=e\.params\.huwCompactTab\?f\+3:Math\.max\(f\+3,k\+1\)\+3;/);
});
test('a long sheet is divided between two systems on paper, a short one is not',()=>{
 const exports={};runInNewContext(t[P+'song-views.js'].text,{exports,module:{exports},require:()=>({})});
 const sheet=n=>{const g=Array.from({length:n},(_,i)=>({tagName:'g',classList:{contains:()=>true},getBBox:()=>({y:20+i*260,height:220})}));const parent={children:g};g.forEach(x=>{x.parentNode=parent;});return {svg:{querySelector:()=>g[0]},vb:{x:0,y:0,width:914,height:20+n*260}};};
 const cuts=n=>{const s=sheet(n);return Array.from(exports.printCuts(s.svg,s.vb));};
 assert.deepEqual(cuts(5),[0,1320]);
 const long=cuts(11);assert.ok(long.length>=4);assert.equal(long.at(-1),2880);
 for(const y of long.slice(1,-1))assert.ok((y-20)%260>220,'cut '+y+' runs through a system');
 for(let i=1;i<long.length;i++)assert.ok(long[i]-long[i-1]<=1.42*914/.85);
});
