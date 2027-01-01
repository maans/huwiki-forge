import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const api={};vm.runInNewContext(await readFile(new URL('../plugins/abc/src/page-view.js',import.meta.url),'utf8'),{exports:api,require:()=>({})});
test('default paper margin leaves 8 mm; explicit user margins are retained',()=>{assert.equal(api.geometry({}).margin,8);assert.equal(api.geometry({'abc-page-margin':'14'}).margin,14);assert.equal(api.geometry({'abc-page-margin':'20'}).margin,20);});
function svg(box,system=true){return {querySelector:q=>!/tab-midi/.test(q)&&system?{}:null,getBBox:()=>box,setAttribute(k,v){this[k]=v;}};}
test('each system is fitted to its own ink instead of a shared oversized canvas',()=>{let a=svg({x:100,y:50,width:800,height:1400}),b=svg({x:0,y:1600,width:1200,height:1100});api.fitSystemBounds([a,b]);assert.equal(a.viewBox,'98 48 804 1404');assert.equal(b.viewBox,'-2 1598 1204 1104');});
test('titles and other non-system content retain their own framing',()=>{let title=svg({x:20,y:10,width:100,height:20},false);api.fitSystemBounds([title]);assert.equal(title.viewBox,undefined);});
test('empty or unavailable bounds do not remove notation',()=>{let a=svg({x:0,y:0,width:0,height:0});api.fitSystemBounds([a]);assert.equal(a.viewBox,undefined);});
