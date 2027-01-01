import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {runInNewContext} from 'node:vm';
const load=async p=>JSON.parse(JSON.parse(await readFile(new URL(`../plugins/${p}/dist/plugin.json`,import.meta.url),'utf8')).text).tiddlers;
const t=await load('abc'),r=await load('repertoire'),P='$:/plugins/huwiki/abc/';
function mod(title,stub={}){const exports={};runInNewContext(t[title].text,{exports,module:{exports},require:n=>stub[n]||{dictionary:{}},console});return exports;}
test('the same zoom steps are offered in every reader',()=>{
 const zoom=Array.from(mod(P+'reader-controls.js').specs.zoom,x=>x[0]);
 assert.deepEqual(zoom,['width','page','25','33','50','67','75','80','90','100','125','150','200']);
});
const note=()=>({el_type:'note'}),bar=()=>({el_type:'bar'});
const line=n=>({staff:[{voices:[Array.from({length:n},()=>[note(),bar()]).flat()]}]});
test('bars per page restart the line count on every page',()=>{
 const sheet=mod(P+'sheet-layout.js');
 const ABC={parseOnly:()=>[{deline:()=>[line(16)],getBarLength:()=>1,getPickupLength:()=>0}]};
 const o=sheet.options(ABC,'x',{'abc-bars-per-line':'4','abc-bars-per-page':'6','abc-print-fixed-page':'yes'});
 assert.deepEqual(JSON.parse(JSON.stringify(o.lineBreaks)),[[3,5,9,11,15].filter(x=>x<15)]);
 assert.deepEqual(Array.from(sheet.measureEnds([bar(),note(),bar(),note()])),[1,null]);
});
test('the book offers bars per line, bars per page, page view and zoom without writing to the score',()=>{
 const s=r['$:/plugins/huwiki/repertoire/book-widget.js'].text,i=s.indexOf('function mountScoreLayout'),f=s.slice(i,s.indexOf('\n}\n',i));
 for(const c of ['huwrep-bars-per-line','huwrep-bars-per-page','huwrep-page-mode','huwrep-page-zoom'])assert.ok(f.includes(c));
 assert.ok(!/addTiddler|setText/.test(f));
});
