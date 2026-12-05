import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';
const source=readFileSync(new URL('../plugins/abc/src/selection-popover.js',import.meta.url),'utf8');
function fixture(saved={}){
 const doc=svgDocument(),frames=new Map(),events={},values={...saved};let serial=0,measurements=0;
 const win=doc.defaultView;Object.assign(win,{innerWidth:1180,innerHeight:820,
  requestAnimationFrame(fn){frames.set(++serial,fn);return serial;},cancelAnimationFrame(id){frames.delete(id);},
  addEventListener(name,fn){(events[name]??=new Set()).add(fn);},removeEventListener(name,fn){events[name]?.delete(fn);},
  getComputedStyle(){return {marginTop:'0px',marginBottom:'0px',overflowY:'visible'};}});
 const host=doc.createElement('main'),column=doc.createElement('div'),abc=doc.createElement('textarea'),controls=doc.createElement('section'),piano=doc.createElement('div');doc.body.append(host);host.append(column);column.append(abc,controls,piano);
 controls.box={x:20,y:600,width:440,height:240};
 const api={};runInNewContext(source,{exports:api,require(){return {language:()=> 'da'};}});
 const popup=api.mount(host,controls,{state:{get:(key,fallback)=>values[key]===undefined?fallback:values[key],set:(key,value)=>values[key]=value}});
 popup.element.box={x:720,y:80,width:440,height:240};
 function note(x=100,y=200){const n=doc.createElement('path');host.append(n);n.getBoundingClientRect=()=>{measurements++;return {left:x,top:y,right:x+10,bottom:y+12,width:10,height:12};};return n;}
 return {doc,win,events,host,column,abc,controls,piano,popup,values,note,frames,measurements:()=>measurements,
  flush(){const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());},
  change(value){const select=controls.querySelector('select');select.value=value;select.dispatch('change');}};
}
test('default inspector stays directly under ABC without measuring selected notes or scheduling scroll work',()=>{
 const f=fixture();assert.equal(f.popup.placement(),'inline');
 for(let i=0;i<30;i++){const note=f.note(i*15);f.popup.show(note);f.popup.refresh(note);f.doc.dispatch('scroll',{target:note});}
 assert.equal(f.controls.parentNode,f.column);assert.equal(f.abc.nextSibling,f.controls);assert.equal(f.controls.nextSibling,f.piano);
 assert.equal(f.popup.visible(),false);assert.equal(f.popup.element.hidden,true);assert.equal(f.measurements(),0);assert.equal(f.frames.size,0);
 assert.match(f.controls.textContent,/Fast under ABC-feltet/);f.popup.destroy();
});
test('legacy fixed settings migrate under ABC while explicit following remains an opt-in',()=>{
 for(const legacy of [{inspectorPlacement:'fixed',inspectorPosition:{left:400,top:200}},{inspectorPinned:true}]){
  const f=fixture(legacy);f.popup.show(f.note());assert.equal(f.popup.placement(),'inline');assert.equal(f.controls.parentNode,f.column);
  if(legacy.inspectorPlacement)assert.equal(f.values.inspectorPlacement,'inline');f.popup.destroy();
 }
 const f=fixture({inspectorPlacement:'follow'});f.popup.show(f.note());assert.equal(f.popup.placement(),'follow');assert.equal(f.popup.visible(),true);assert.ok(f.measurements()>0);
 f.change('inline');assert.equal(f.values.inspectorPlacement,'inline');assert.equal(f.abc.nextSibling,f.controls);assert.equal(f.controls.nextSibling,f.piano);f.popup.destroy();
});
test('explicit floating placement is clearly named and remains stationary across selection and source scrolling',()=>{
 const f=fixture({inspectorPlacement:'pinned',inspectorPosition:{left:300,top:500}});f.popup.show(f.note());
 const position={left:f.popup.element.style.left,top:f.popup.element.style.top};
 for(let i=0;i<20;i++){f.popup.show(f.note(i*20,i*30));f.popup.refresh();f.doc.dispatch('scroll',{target:f.abc});}
 assert.deepEqual({left:f.popup.element.style.left,top:f.popup.element.style.top},position);assert.equal(f.measurements(),0);assert.equal(f.frames.size,0);
 assert.match(f.controls.textContent,/Flydende · fast på skærmen/);
 f.change('inline');f.popup.destroy();for(const listeners of Object.values(f.events))assert.equal(listeners.size,0);
});
test('a chosen follow mode can be restored and cleanup cancels its scheduled work',()=>{
 const f=fixture();f.popup.show(f.note());f.change('follow');assert.equal(f.values.inspectorPlacement,'follow');
 f.popup.refresh(f.note(400));assert.equal(f.frames.size,1);f.popup.destroy();assert.equal(f.frames.size,0);assert.equal(f.controls.parentNode,f.column);
});
