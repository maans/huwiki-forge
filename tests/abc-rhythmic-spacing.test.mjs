import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {regularizeRhythm,patchSpacerTiming,patchRhythmicSpacing} from '../scripts/abcjs-chord-lane-patch.mjs';
function item(x,duration,type='note',extra={}){return {x,w:9,extraw:0,minspacing:1,duration,abcelem:{el_type:type},setX(x){this.x=x;},...extra};}
function group(){let a=[item(0,0,'bar'),item(25,.125),item(50,.125,'note',{extraw:-14}),item(61,.25),item(72,.5),item(100,0,'bar')],b=[item(0,0,'bar'),item(25,.25),item(61,.25),item(72,.25),item(83,.25),item(100,0,'bar')];b.slice(1,-1).forEach(e=>e.abcelem.style='rhythm');return {startx:0,voices:[{children:a},{children:b}],w:100,setWidth(w){this.w=w;}};}
function check(g){const a=g.voices[0].children,b=g.voices[1].children,x=b.slice(1,-1).map(e=>e.x),cell=x[1]-x[0];for(let i=2;i<x.length;i++)assert.ok(Math.abs((x[i]-x[i-1])-cell)<1e-6);assert.ok(x[0]-b[0].x<cell*.5);assert.equal(a[1].x,b[1].x);assert.equal(a[3].x,b[2].x);assert.equal(a[4].x,b[3].x);assert.equal(a.at(-1).x,b.at(-1).x);}
test('slash beats stay evenly spaced with a smaller opening gap and unchanged durations',()=>{let g=group(),durations=g.voices.map(v=>v.children.map(e=>e.duration));regularizeRhythm(g);check(g);assert.deepEqual(g.voices.map(v=>v.children.map(e=>e.duration)),durations);assert.equal(g.w,g.voices[0].children.at(-1).x);});
test('an opening eighth rest cannot consume the rest of the bar',()=>{let g=group();g.voices[0].children[1].abcelem.rest={type:'rest'};g.voices[0].children[1].x=50;regularizeRhythm(g);check(g);});
test('accidentals on later beats cannot stretch the slash grid',()=>{let g=group();g.voices[0].children[4].extraw=-30;regularizeRhythm(g);check(g);assert.equal(g.w,100);});
test('single-part comping also receives equal beat spacing and a smaller opening gap',()=>{let g=group();g.voices.shift();regularizeRhythm(g);let x=g.voices[0].children.map(e=>e.x);assert.ok(Math.abs(x[2]-x[1]-(x[3]-x[2]))<1e-6);assert.ok(x[1]-x[0]<x[5]-x[4]);});
test('notation without a complete slash row retains its optical layout',()=>{let g=group();g.voices.pop();assert.equal(regularizeRhythm(g),0);assert.equal(g.w,100);assert.equal(g.voices[0].children[1].x,25);});
function dotted(width=240){
 const melody=[item(0,0,'bar')],slashes=[item(0,0,'bar')];
 for(let beat=0;beat<4;beat++){
  melody.push(item(20+beat*50,.1875),item(55+beat*50,.0625));
  const slash=item(20+beat*50,.25);slash.abcelem.style='rhythm';slashes.push(slash);
 }
 melody.push(item(width,0,'bar'));slashes.push(item(width,0,'bar'));
 return {startx:0,voices:[{children:melody},{children:slashes}],w:width,setWidth(w){this.w=w;}};
}
test('dotted eighths use optical spacing while the final beat has the same subdivision as earlier beats',()=>{
 const g=dotted(),before=g.voices.map(v=>v.children.map(e=>e.duration));regularizeRhythm(g);
 const m=g.voices[0].children,s=g.voices[1].children,cell=s[2].x-s[1].x;
 for(let beat=0;beat<4;beat++){
  assert.equal(m[1+2*beat].x,s[1+beat].x);
  assert.ok(Math.abs((m[2+2*beat].x-m[1+2*beat].x)/cell-.56)<1e-6);
 }
 assert.deepEqual(g.voices.map(v=>v.children.map(e=>e.duration)),before);
 assert.equal(g.w,240);
});
test('final sixteenth noteheads and flags fit before the bar without widening the measure',()=>{
 for(const width of [100,160,240,400]){
  const g=dotted(width),m=g.voices[0].children;m.at(-2).w=17;m.at(-2).minspacing=3;
  regularizeRhythm(g);
  for(const n of m.slice(1,-1))assert.ok(n.x+n.w+n.minspacing+6<=width+1e-6);
  assert.equal(g.w,width);assert.equal(m.at(-1).x,width);
 }
});
test('four final sixteenths stay evenly spaced with visible clearance before the next measure',()=>{
 for(const width of [100,160,240]){
  const g=dotted(width),m=g.voices[0].children;
  m.splice(1,8,item(10,.75),...Array.from({length:4},(_,i)=>item(30+i*12,.0625)));
  const durations=m.map(e=>e.duration);regularizeRhythm(g);
  const last=m.slice(-5,-1),gap=last[1].x-last[0].x;
  for(let i=2;i<4;i++)assert.ok(Math.abs(last[i].x-last[i-1].x-gap)<1e-6);
  assert.ok(last[3].x+last[3].w+last[3].minspacing+6<=width+1e-6);
  assert.deepEqual(m.map(e=>e.duration),durations);assert.equal(g.w,width);
 }
});
test('simultaneous four-sixteenth groups keep equal gaps beside a dotted pair',()=>{
 const g=dotted(),v=[item(0,0,'bar')];for(let i=0;i<16;i++)v.push(item(i*10,.0625));v.push(item(240,0,'bar'));
 g.voices.push({children:v});regularizeRhythm(g);
 for(let beat=0;beat<4;beat++){
  const a=v.slice(1+beat*4,5+beat*4),gap=a[1].x-a[0].x;
  for(let i=2;i<4;i++)assert.ok(Math.abs(a[i].x-a[i-1].x-gap)<1e-6);
  assert.equal(a[3].x,g.voices[0].children[2+beat*2].x);
 }
});
test('opening accidentals fit after the bar while all voices keep common onsets',()=>{
 const g=dotted();g.voices[0].children[1].extraw=-15;regularizeRhythm(g);
 const m=g.voices[0].children,s=g.voices[1].children;
 assert.ok(m[1].x+m[1].extraw>=2);
 for(let beat=0;beat<4;beat++)assert.equal(m[1+2*beat].x,s[1+beat].x);
});
test('vendor patch upgrades earlier spacing implementations and is idempotent',async()=>{let pkg=JSON.parse(await readFile(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8'));let source=JSON.parse(pkg.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text;let patched=patchSpacerTiming(source);assert.equal(patchSpacerTiming(patched),patched);assert.equal(patchRhythmicSpacing(patched),patched);assert.throws(()=>patchRhythmicSpacing('unknown'));});

