import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const exports={};const code=await readFile(new URL('../plugins/abc/src/page-view.js',import.meta.url),'utf8');
runInNewContext(code.replace(/\}\)\(\);\s*$/,'exports.testPack=pack;exports.testGeometry=geometry;})();'),{exports,require:()=>({}),WeakMap});
const sheet=(n,height,more={})=>Array.from({length:n},(_,i)=>({system:true,height,bars:4,...(more[i]||{})}));
const pages=(fields,items)=>{const g=exports.testGeometry(fields);return exports.testPack(items.map(x=>({...x,height:x.height*g.capacity})),g);};
test('a few systems left over move up to the first page',()=>{
 const p=pages({},sheet(9,.1333));assert.equal(p.length,1);assert.equal(p[0].systems,9);assert.ok(p[0].scale>.8&&p[0].scale<.84);
});
test('a tune that fits is not made smaller',()=>{const p=pages({},sheet(7,.14));assert.equal(p.length,1);assert.equal(p[0].scale,1);});
test('a longer tune keeps its size and its pages',()=>{const p=pages({},sheet(10,.15));assert.equal(p.length,2);assert.ok(p.every(x=>x.scale===1));});
test('a chosen number of bars per page and a written page break are kept',()=>{
 assert.ok(pages({'abc-print-fixed-page':'yes','abc-bars-per-page':'16','abc-bars-per-line':'4'},sheet(9,.1333)).length>1);
 assert.ok(pages({'abc-lines-per-page':'6'},sheet(9,.1333)).length>1);
 assert.equal(pages({},sheet(9,.1333,{5:{breakBefore:true}})).length,2);
});
