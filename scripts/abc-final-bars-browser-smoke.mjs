import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const root=new URL('../',import.meta.url);
const pkg=JSON.parse(await readFile(new URL('plugins/abc/dist/plugin.json',root),'utf8'));
const vendor=JSON.parse(pkg.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text;
const rules=await readFile(new URL('plugins/abc/src/engraving-rules.js',root),'utf8');
const source=await readFile(new URL('tests/fixtures/san-francisco-bars-33-40.abc',root),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 await page.setContent('<div id="score"></div>');
 await page.addScriptTag({content:vendor});
 await page.addScriptTag({content:'window.engravingRules={};(function(exports,require){'+rules+'})(window.engravingRules,()=>({scan:()=>[]}));'});
 const internal=await page.evaluate(source=>{
  const tune=ABCJS.renderAbc('score',source,{staffwidth:1100,add_classes:true,lineBreaks:[[7]],wrap:null,afterParsing:tune=>engravingRules.prepare(tune,{'abc-parts-new-line':'no'})})[0];
  return tune.engraver.staffgroups.map(group=>group.voices.map((v,voice)=>{
   let time=0,bars=[];for(const b of v.children){
    if(b.abcelem.el_type==='bar')bars.push({voice,time,x:b.x,type:b.abcelem.type,strokes:b.children.filter(c=>c.type==='bar').map(c=>({x:c.x,dx:c.dx}))});
    if(b.abcelem.el_type==='note')time+=Number(b.duration)||0;
   }return bars;
  }));
 },source);
 console.log('Internal section bar edges',internal.map(g=>g.flat().filter(b=>b.type==='bar_thin_thin').map(b=>({voice:b.voice,time:b.time,x:b.x}))));
 for(const group of internal){
  const doubles=group.flat().filter(b=>b.type==='bar_thin_thin'&&b.time>0&&b.time<8);
  if(doubles.length){const edges=doubles.map(b=>Math.max(...b.strokes.map(s=>s.x)));assert.ok(Math.max(...edges)-Math.min(...edges)<.05,'Internal double strokes align');}
 }
 for(const width of [650,1100,1600])for(const transpose of [0,2]){
  const result=await page.evaluate(({source,width,transpose})=>{
   const tune=ABCJS.renderAbc('score',source,{staffwidth:width,visualTranspose:transpose,add_classes:true})[0];
   return tune.engraver.staffgroups.map(g=>g.voices.map(v=>{
    const b=v.children.at(-1),strokes=b.children.filter(c=>c.type==='bar');
    return {edge:Math.max(...strokes.map(c=>c.x)),strokes:strokes.length,detached:b.children.some(c=>Math.abs(c.x-b.x-c.dx)>1e-6)};
   }));
  },{source,width,transpose});
  assert.equal(result[0].length,17);
  for(const system of result){
   assert.ok(system.every(b=>!b.detached),'all strokes, annotations and dots must move together');
   assert.ok(Math.max(...system.map(b=>b.edge))-Math.min(...system.map(b=>b.edge))<1e-6,'all staves must share the final bar position');
  }
  assert.ok(result[0].every(b=>b.strokes===2),'measure 36 retains both strokes');
 }
 console.log('San Francisco: both strokes align across 17 parts at three widths and two transpositions');
}finally{await browser.close();}
