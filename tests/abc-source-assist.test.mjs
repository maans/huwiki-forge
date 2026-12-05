import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';

const code=await readFile(new URL('../plugins/abc/src/source-assist.js',import.meta.url),'utf8');
function editor(source){
 const doc=svgDocument(),create=doc.createElement;let replacements=0;
 doc.createElement=function(tag){const node=create(tag);if(tag==='pre'||tag==='span'){
  let html='';Object.defineProperty(node,'innerHTML',{get:()=>html+node.children.map(n=>n.innerHTML||'').join(''),set(value){
   html=String(value);node.replaceChildren();replacements++;
  }});
 }return node;};
 const area=doc.createElement('textarea');area.value=source;area.scrollTop=0;area.scrollLeft=0;doc.body.appendChild(area);
 const module={};runInNewContext(code,{exports:module,document:doc,setTimeout});
 const assist=module.mount(area),pre=doc.querySelector('pre');
 return {doc,area,pre,assist,highlight:module.highlight,replacements:()=>replacements};
}

test('scrolling a large ABC source retains the highlighted DOM and synchronizes both offsets',()=>{
 const source='X:1\nT:Large score\nM:4/4\nL:1/8\nK:C\n'+Array.from({length:14},(_,n)=>
  'V:'+n+'\n'+('CDEF GABc | z8 |\n').repeat(60)).join('');
 const {area,pre,assist,replacements}=editor(source),start=source.lastIndexOf('z8');
 assist.setSelection([{start,end:start+2}]);
 const html=pre.innerHTML,painted=replacements(),lines=pre.children.slice();assert.match(html,/huwabc-source-match/);
 for(let i=1;i<=200;i++){
  area.scrollTop=i*17;area.scrollLeft=i%31;area.dispatch('scroll');
  assert.equal(pre.scrollTop,area.scrollTop);assert.equal(pre.scrollLeft,area.scrollLeft);
 }
 assist.update();assist.setSelection([{start,end:start+2}]);
 assert.equal(replacements(),painted,'scroll and repeated selection updates do not rebuild thousands of colored spans');
 assert.equal(pre.innerHTML,html,'the persistent source selection survives scrolling');
 const earlier=source.indexOf('CDEF');assist.setSelection([{start:earlier,end:earlier+1}]);
 assert.equal(replacements(),painted+2,'a distant selection repaints only the old and new lines');
 assert.ok(pre.children.every((node,i)=>node===lines[i]),'all existing source-line elements are retained');
 assist.clearSelection();assert.equal(replacements(),painted+3);assert.doesNotMatch(pre.innerHTML,/huwabc-source-match/);
 area.value+='\nT:Edited & safe';area.dispatch('input',{isComposing:true});
 assert.ok(replacements()>painted+3);assert.match(pre.innerHTML,/Edited &amp; safe/);
 const edited=replacements();assist.update();assert.equal(replacements(),edited,'an unchanged source update reuses the rendered text');
});

test('line-scoped highlights preserve UTF-16 offsets, multiline selections, blank lines and end insertions',()=>{
 const source='X:1\nT:A & B 🌟\nK:C\nCDEF|\n\nw:la la\n';
 const {pre,assist,highlight}=editor(source),note=source.indexOf('CDEF'),blank=source.indexOf('\n\n')+1;
 for(const ranges of [null,[{start:note,end:note+2}],[{start:note+2,end:source.indexOf('w:')+4}],
  [{start:blank,end:blank}],[{start:source.length,end:source.length}],[{start:-5,end:source.length+50}],
  [{start:note,end:note},{start:note,end:note}],[{start:0,end:source.length}]]){
  assist.setSelection(ranges);assert.equal(pre.innerHTML,highlight(source,ranges));
 }
});

test('source selection bounds use the first rendered fragment and existing scroll offsets',()=>{
 const {doc,pre,assist}=editor('X:1\nK:C\nCDEF|');
 assert.equal(assist.selectionBounds(),null);
 const mark=doc.createElement('span');mark.className='huwabc-source-match';pre.appendChild(mark);
 pre.scrollTop=640;pre.scrollLeft=23;
 pre.getBoundingClientRect=()=>({top:200,left:100});
 mark.getClientRects=()=>[
  {top:236,bottom:256,left:124,right:142,width:18,height:20},
  {top:256,bottom:276,left:108,right:130,width:22,height:20}
 ];
 assert.deepEqual(JSON.parse(JSON.stringify(assist.selectionBounds())),{top:676,bottom:696,left:47,right:65});
 mark.getClientRects=()=>[];mark.getBoundingClientRect=()=>({width:0,height:0});
 assert.equal(assist.selectionBounds(),null,'a hidden source does not invent a selection position');
});
