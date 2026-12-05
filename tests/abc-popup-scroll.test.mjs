import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';
const popup={};
runInNewContext(readFileSync(new URL('../plugins/abc/src/popup-behavior.js',import.meta.url),'utf8'),{exports:popup});
function fixture(containScroll=true){
 const doc=svgDocument();doc.defaultView.getComputedStyle=node=>({overflowX:'visible',overflowY:'visible',direction:'ltr',...node.scrollCss});
 const make=(tag,cls,parent)=>{const node=doc.createElement(tag);node.className=cls||'';parent.appendChild(node);Object.assign(node,{scrollTop:0,scrollLeft:0,scrollHeight:100,clientHeight:100,scrollWidth:100,clientWidth:100});return node;};
 const host=make('div','host',doc.body),paper=make('div','huwabc-page-viewport',host),root=make('section','huwabc-mini-mixer',host);
 const header=make('div','header',root),list=make('div','list',root),item=make('button','item',list);
 Object.assign(paper,{scrollHeight:2000,scrollTop:200,scrollCss:{overflowY:'auto'}});
 Object.assign(list,{scrollHeight:600,scrollTop:150,scrollCss:{overflowY:'auto'}});
 let outer=0;host.addEventListener('wheel',()=>outer++);host.addEventListener('touchmove',()=>outer++);
 const release=popup.bind(root,{containScroll,scrollHost:host});
 return {doc,make,host,paper,root,header,list,item,release,outer:()=>outer};
}
const wheel=(target,options={})=>target.dispatch('wheel',{deltaX:0,deltaY:40,deltaMode:0,cancelable:true,...options});
const point=(x,y,id=1)=>({clientX:x,clientY:y,identifier:id});

test('mixer lists scroll natively while header and both edges stay inside the mixer',()=>{
 const f=fixture();
 const middle=wheel(f.item);assert.equal(middle.defaultPrevented,false,'native list scrolling remains available');assert.equal(middle.stopped,true);
 f.list.scrollTop=500;assert.equal(wheel(f.item).defaultPrevented,true);
 f.list.scrollTop=0;assert.equal(wheel(f.item,{deltaY:-40}).defaultPrevented,true);
 for(const deltaY of [-40,40])assert.equal(wheel(f.header,{deltaY}).defaultPrevented,true,'non-scrolling chrome must not scroll the page');
 f.list.scrollHeight=f.list.clientHeight;assert.equal(wheel(f.item).defaultPrevented,true,'a short tab still contains the gesture');
 assert.equal(f.paper.scrollTop,200);assert.equal(f.outer(),0);
 const outside=wheel(f.paper);assert.equal(outside.defaultPrevented,false);assert.equal(f.outer(),1,'outside wheel remains available');
 f.release();
});
test('horizontal, shifted and diagonal trackpad gestures use inner scroll ranges without forwarding',()=>{
 const f=fixture();
 assert.equal(wheel(f.item,{deltaX:80,deltaY:0}).defaultPrevented,true);
 assert.equal(wheel(f.item,{deltaY:80,shiftKey:true}).defaultPrevented,true);
 assert.equal(wheel(f.item,{deltaX:80,deltaY:4}).defaultPrevented,false,'even a small vertical component can scroll the list');
 assert.equal(wheel(f.item,{deltaX:150,deltaY:120}).defaultPrevented,false,'a horizontal-dominant trackpad gesture keeps vertical scrolling');
 assert.equal(wheel(f.item,{deltaX:4,deltaY:80}).defaultPrevented,false,'vertical trackpad motion stays native');
 f.list.scrollTop=500;assert.equal(wheel(f.item,{deltaX:150,deltaY:120}).defaultPrevented,true,'neither axis has room at the list edge');
 Object.assign(f.list,{scrollWidth:500,scrollLeft:100,scrollCss:{overflowX:'auto',overflowY:'auto'}});
 assert.equal(wheel(f.item,{deltaX:4,deltaY:80}).defaultPrevented,false,'available horizontal scrolling also survives a vertical-dominant gesture');
 assert.equal(wheel(f.item,{deltaX:80,deltaY:0}).defaultPrevented,false);
 f.list.scrollLeft=400;assert.equal(wheel(f.item,{deltaX:80,deltaY:0}).defaultPrevented,true);
 f.list.scrollCss.direction='rtl';f.list.scrollLeft=-100;assert.equal(wheel(f.item,{deltaX:-80,deltaY:0}).defaultPrevented,false);
 f.list.scrollLeft=-400;assert.equal(wheel(f.item,{deltaX:-80,deltaY:0}).defaultPrevented,true);
 assert.equal(f.paper.scrollTop,200);assert.equal(f.outer(),0);f.release();
});
test('nested native select lists and their parent list retain their own scrolling',()=>{
 const f=fixture(),select=f.make('select','',f.list);Object.assign(select,{scrollHeight:800,scrollTop:60});
 assert.equal(wheel(select).defaultPrevented,false,'native select overflow need not be CSS auto');
 select.scrollTop=700;assert.equal(wheel(select).defaultPrevented,false,'the inner list can hand off to its mixer tab');
 f.list.scrollTop=500;assert.equal(wheel(select).defaultPrevented,true,'only the mixer boundary ends the chain');
 assert.equal(f.paper.scrollTop,200);f.release();
});
test('one-finger edge gestures are contained while pinch and browser zoom remain native',()=>{
 const f=fixture();
 f.item.dispatch('touchstart',{touches:[point(50,80)]});
 const middle=f.item.dispatch('touchmove',{touches:[point(50,60)],cancelable:true});assert.equal(middle.defaultPrevented,false);assert.equal(middle.stopped,true);
 f.list.scrollTop=500;assert.equal(f.item.dispatch('touchmove',{touches:[point(50,40)],cancelable:true}).defaultPrevented,true);
 f.list.scrollTop=0;assert.equal(f.item.dispatch('touchmove',{touches:[point(50,70)],cancelable:true}).defaultPrevented,true);
 f.header.dispatch('touchstart',{touches:[point(40,70)]});assert.equal(f.header.dispatch('touchmove',{touches:[point(70,70)],cancelable:true}).defaultPrevented,true);
 const pinch=f.item.dispatch('touchmove',{touches:[point(50,40),point(80,40,2)],cancelable:true});assert.equal(pinch.defaultPrevented,false);assert.equal(pinch.stopped,false);
 const zoom=wheel(f.header,{ctrlKey:true});assert.equal(zoom.defaultPrevented,false);assert.equal(zoom.stopped,false);
 assert.equal(f.paper.scrollTop,200);f.release();
});
test('native range touch dragging keeps its default action while vertical edge gestures remain contained',()=>{
 const f=fixture(),slider=f.make('input','',f.list);slider.type='range';f.list.scrollTop=500;
 slider.dispatch('touchstart',{touches:[point(80,50)]});
 const drag=slider.dispatch('touchmove',{touches:[point(40,52)],cancelable:true});
 assert.equal(drag.defaultPrevented,false,'the browser must receive the native slider default action');assert.equal(drag.stopped,true);
 slider.dispatch('touchend',{touches:[]});slider.dispatch('touchstart',{touches:[point(80,50)]});
 const edge=slider.dispatch('touchmove',{touches:[point(80,20)],cancelable:true});
 assert.equal(edge.defaultPrevented,true,'a vertical gesture at the list edge still cannot scroll the page');assert.equal(edge.stopped,true);
 f.list.scrollTop=150;
 assert.equal(slider.dispatch('touchmove',{touches:[point(80,0)],cancelable:true}).defaultPrevented,false,'vertical scrolling within the list stays native');
 assert.equal(wheel(slider,{deltaX:40,deltaY:0}).defaultPrevented,true,'the range exception applies only to touch dragging');
 assert.equal(f.paper.scrollTop,200);assert.equal(f.outer(),0);f.release();
});
test('containment listeners are removed on cleanup and other popups keep their original scroll forwarding',()=>{
 const f=fixture();f.release();assert.equal(wheel(f.header).defaultPrevented,false);assert.equal(f.outer(),1);
 for(const listeners of Object.values(f.root.listeners))assert.equal(listeners.length,0);
 const old=fixture(false);old.list.scrollTop=500;const event=wheel(old.item);
 assert.equal(event.defaultPrevented,true);assert.equal(old.paper.scrollTop,240);assert.equal(old.root.listeners.touchmove,undefined);
 old.release();
});
