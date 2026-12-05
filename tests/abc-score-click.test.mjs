import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const gestures={};
runInNewContext(readFileSync(new URL('../plugins/abc/src/score-click.js',import.meta.url),'utf8'),{exports:gestures});

test('both clicks of a double click reach the score and a drag or touch cancellation never does',()=>{
 const handlers=new Map(),target={closest:()=>null};
 const surface={
  addEventListener:(name,handler)=>handlers.set(name,handler),
  removeEventListener:(name,handler)=>{if(handlers.get(name)===handler)handlers.delete(name);}
 };
 let clicks=0;
 const unbind=gestures.bind(surface,()=>{clicks++;});
 const fire=(name,properties={})=>handlers.get(name)({
  target,button:0,detail:1,isPrimary:true,pointerId:1,clientX:40,clientY:50,...properties
 });
 const tap=(options={})=>{fire('pointerdown');fire('pointerup');fire('click',options);};
 tap();tap({detail:2});
 assert.equal(clicks,2);

 fire('pointerdown');fire('pointermove',{clientX:66});fire('pointerup');fire('click');
 fire('pointerdown');fire('pointercancel');fire('click');
 fire('pointerdown');fire('pointerdown',{isPrimary:false,pointerId:2});fire('pointerup');fire('click');
 assert.equal(clicks,2);
 tap({target:{closest:()=>({})}});tap({ctrlKey:true});
 assert.equal(clicks,2);
 tap();
 assert.equal(clicks,3);
 unbind();
 assert.equal(handlers.size,0);
});
