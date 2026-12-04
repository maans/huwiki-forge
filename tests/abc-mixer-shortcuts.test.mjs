import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../plugins/abc/src/keyboard-shortcuts.js',import.meta.url),'utf8');
function harness(){
 const listeners={},doc={activeElement:null,querySelector:()=>null,addEventListener:(k,fn)=>listeners[k]=fn,removeEventListener:k=>delete listeners[k]},exports={};
 const host=()=>({isConnected:true,hasAttribute:()=>true,getBoundingClientRect:()=>({width:200,height:200,top:0,left:0,right:200,bottom:200}),contains:n=>n?.parent===h,addEventListener(){},removeEventListener(){}});let h=host();
 vm.runInNewContext(source,{exports,document:doc,window:{addEventListener(){},removeEventListener(){}},innerWidth:1000,innerHeight:800});
 const event=(target,options={})=>({target,key:' ',code:'Space',shiftKey:true,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){},...options});
 return {exports,listeners,doc,h,event};
}
function control(kind){return {kind,closest(selector){if(kind==='text')return this;if(selector.startsWith('input,textarea'))return this;if(kind==='range'&&selector.startsWith('input:not'))return null;return null;}};}
test('Shift+Space belongs to the mixer owner, including a detached sidebar slider; focus and ordinary Space survive',()=>{
 const {exports,listeners,doc,h,event}=harness(),button=control('button'),slider=control('range');let first=0,second=0;
 const stop=exports.register(h,{Space:()=>{first++;}},{ownsTarget:n=>n===button||n===slider});
 const other={...h,contains:()=>false};const stopOther=exports.register(other,{Space:()=>{second++;}},{ownsTarget:()=>false});
 doc.activeElement=slider;const e=event(slider);listeners.keydown(e);assert.equal(first,1);assert.equal(second,0);assert.equal(e.defaultPrevented,true);assert.equal(doc.activeElement,slider);
 listeners.keydown(event(slider,{repeat:true}));assert.equal(first,1);const up=event(slider);listeners.keyup(up);assert.equal(up.defaultPrevented,true);
 const ordinary=event(button,{shiftKey:false});listeners.keydown(ordinary);assert.equal(ordinary.defaultPrevented,false);assert.equal(first,1);
 const typing=event(control('text'));listeners.keydown(typing);assert.equal(typing.defaultPrevented,false);assert.equal(first,1);
 const unrelated=event(control('button'));listeners.keydown(unrelated);assert.equal(unrelated.defaultPrevented,false);assert.equal(second,0);
 stop();stopOther();assert.equal(listeners.keydown,undefined);
});
test('An unrelated open dialog prevents a sidebar transport shortcut',()=>{
 const {exports,listeners,doc,h,event}=harness(),button=control('button');let plays=0;h.contains=()=>false;doc.querySelector=()=>({contains:()=>false});const stop=exports.register(h,{Space:()=>plays++},{ownsTarget:()=>true});const e=event(button);listeners.keydown(e);assert.equal(plays,0);assert.equal(e.defaultPrevented,false);stop();
});
