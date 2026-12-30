import test from 'node:test';
import assert from 'node:assert/strict';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),B=load('$:/plugins/huwiki/audiosuite-abc/bends.js'),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js'),ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Plan=load('$:/plugins/huwiki/abc/repeat-plan.js');
const keys=abc=>{const parse=()=>ABC.parseOnly(abc)[0],form=Align.form(Plan.build(ABC,abc,null));return B.keys(Align.notes(parse()),form).map(n=>[n.key,n.pitch]);};
test('the text is readable and comes back unchanged',()=>{
 const text='bar 2 note 1: 0% -100, 35% 0, 100% 0; vibrato 30 5.2 40%\nbar 2 note 1 part 2: 0% 0, 50% 100\nbar 10 note 3: vibrato 20 5 0%';
 const all=B.parse(text);assert.deepEqual(Object.keys(all),['2.1','2.1.2','10.3']);assert.equal(B.format(all),text);
 assert.deepEqual(all['2.1'].points,[[0,-100],[.35,0],[1,0]]);
});
test('text written by hand is tolerated, and nonsense is ignored',()=>{
 assert.deepEqual(B.parse('Bar 1 Note 2 : 50% +50 , 0% 0\n\nhello\nbar 3 note 1: abc')['1.2'].points,[[0,0],[.5,50]]);
 assert.deepEqual(Object.keys(B.parse('bar 3 note 1: abc')),[]);assert.equal(B.read('0% x'),null);
 assert.equal(B.clean(B.read('0% 9000')).points[0][1],B.LIMIT);
 assert.equal(B.clean({points:[[0,0],[1,0]]}),null);
});
test('a curve runs straight between points and holds outside them',()=>{
 const p=[[.2,0],[.6,200]];assert.equal(B.bend(p,0),0);assert.ok(Math.abs(B.bend(p,.4)-100)<1e-9);assert.equal(B.bend(p,1),200);
});
test('vibrato has the written depth and speed, and starts where it should',()=>{
 const c={points:[],vibrato:{depth:40,rate:5,from:.5}},v=[];for(let i=0;i<=2000;i++)v.push(B.value(c,i/2000,2));
 assert.ok(v.slice(0,1000).every(x=>x===0));assert.ok(Math.abs(Math.max(...v)-40)<1);
 let up=0;for(let i=1001;i<2000;i++)if(v[i-1]<0&&v[i]>=0)up++;assert.ok(up>=4&&up<=5,String(up));
});
test('a drawn line becomes few points with the same shape',()=>{
 const line=[];for(let i=0;i<=200;i++)line.push([i/200,Math.min(200,i*2)+Math.sin(i)*2]);
 const c=B.draw(null,line);assert.ok(c.points.length<8,String(c.points.length));for(const [x,y] of line)assert.ok(Math.abs(B.bend(c.points,x)-y)<8);
});
test('drawing in the middle keeps the rest of the note',()=>{
 const old={points:[[0,-100],[.2,0],[.8,0],[1,200]],vibrato:{depth:20,rate:5,from:0}},c=B.draw(old,[[.4,50],[.5,50],[.6,50]]);
 for(const [x,y] of [[0,-100],[.1,-50],[.3,0],[.5,50],[.7,0],[.9,100],[1,200]])assert.ok(Math.abs(B.bend(c.points,x)-y)<1,x+': '+B.bend(c.points,x));
 assert.equal(c.vibrato.depth,20);assert.deepEqual(old.points.length,4);
});
test('a heard slide is made editable',()=>{
 const row=[];for(let i=0;i<=100;i++)row.push([2+i/100,i===50?null:67-Math.min(2,i/40)]);
 const c=B.fromHeard(row,67,2,3);assert.ok(c.points.length<=5);assert.ok(Math.abs(B.bend(c.points,.4)+100)<12);assert.ok(Math.abs(B.bend(c.points,1)+200)<12);
 assert.equal(B.fromHeard([[0,null],[1,null]],60,0,1),null);
});
test('notes are named by bar, number and part; ties, rests, chords and grace notes do not disturb',()=>{
 assert.deepEqual(keys('X:1\nM:4/4\nL:1/4\nK:C\nC z D E-|E F G2|]\n').map(x=>x[0]),['1.1','1.2','1.3','2.1','2.2']);
 assert.deepEqual(keys('X:1\nM:4/4\nL:1/4\nK:C\n[CE]2 {d}G2|]\n').map(x=>x[0]).sort(),['1.1','1.2','1.3','1.4']);
 assert.deepEqual(keys('X:1\nM:4/4\nL:1/4\nK:C\nV:1\nC4|D4|]\nV:2\nE4|F4|]\n').map(x=>x[0]).sort(),['1.1','1.1.2','2.1','2.1.2']);
});
test('changing one bar leaves the bends in the other bars where they were',()=>{
 const a=keys('X:1\nM:4/4\nL:1/4\nK:C\nC D E F|G A B c|]\n'),b=keys('X:1\nM:4/4\nL:1/4\nK:C\nC2 D E/F/|G A B c|]\n');
 assert.deepEqual(a.filter(x=>x[0][0]==='2'),b.filter(x=>x[0][0]==='2'));
});
test('every ready-made shape is kept as written',()=>{for(const [name,points] of Object.entries(B.shapes))assert.deepEqual(B.clean({points}).points,points,name);});
test('a heard vibrato is stored as depth and speed, also on a slide',()=>{
 for(const [rate,depth,slide] of [[5.5,30,0],[4,60,0],[6,40,-200]]){
  const row=[];for(let t=0;t<=2;t+=.01)row.push([1+t,60+(depth*Math.sin(2*Math.PI*rate*t)+slide*t/2)/100]);
  const c=B.fromHeard(row,60,1,3);assert.ok(c.vibrato,'found');assert.ok(Math.abs(c.vibrato.rate-rate)<.3,c.vibrato.rate+' '+rate);assert.ok(Math.abs(c.vibrato.depth-depth)<depth*.2,c.vibrato.depth+' '+depth);
  assert.ok(c.points.length<=4,JSON.stringify(c.points));assert.ok(Math.abs(B.bend(c.points,.5)-slide/2)<15);
 }
});
test('bends without a regular waver do not become vibrato',()=>{
 for(const f of [t=>Math.min(100,t*200),t=>t<.5?0:-100,t=>100*Math.sin(Math.PI*t),t=>(Math.sin(t*37)+Math.sin(t*91))*8]){
  const row=[];for(let t=0;t<=1;t+=.01)row.push([t,60+f(t)/100]);const c=B.fromHeard(row,60,0,1);assert.ok(!c||!c.vibrato);
 }
});
test('every note has its name, also after repeats and an ending for several times',()=>{
 const abc='X:1\nM:4/4\nL:1/4\nK:C\nV:1\nCDEF|:GABc|[1-3cBAG:|[4[M:2/4]EF|:[M:4/4]c4:|C4|]\nV:2\nC,4|:G,4|[1-3A,4:|[4[M:2/4]E,2|:[M:4/4]C4:|C,4|]';
 const plan=Plan.build(ABC,abc,null),sheet=Align.sheet(plan),form=Align.form(plan),notes=B.keys(Align.once(ABC.parseOnly(abc)[0]),sheet);
 assert.ok(notes.every(n=>n.key));assert.equal(sheet.length,6);assert.ok(form.length>10);
 const bar=visit=>Align.perform(notes,sheet,form).filter(n=>!n.part&&n.start>=form[visit].start-1e-6&&n.start<form[visit].start+form[visit].length-1e-6).map(n=>n.pitch);
 const want={1:[60,62,64,65],2:[67,69,71,72],3:[72,71,69,67],4:[64,65],5:[72],6:[60]};form.forEach((f,i)=>assert.deepEqual(bar(i),want[f.measure],'visit '+i+', bar '+f.measure));
});
