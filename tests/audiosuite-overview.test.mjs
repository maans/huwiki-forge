import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js'),Listen=load('$:/plugins/huwiki/audiosuite-abc/listen.js'),ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Plan=load('$:/plugins/huwiki/abc/repeat-plan.js');
const run=work=>{let step;while(!(step=work.next()).done);return step.value;};
// pitch(t) gives the sounding MIDI number, so the right answer is known.
function sing(parts,seconds){
 const out=new Float32Array(seconds*Align.RATE);
 for(const {from,to,pitch} of parts){let phase=0;for(let i=Math.round(from*Align.RATE);i<to*Align.RATE;i++){phase+=2*Math.PI*440*2**((pitch(i/Align.RATE-from)-69)/12)/Align.RATE;out[i]+=.2*(Math.sin(phase)+.5*Math.sin(2*phase)+.3*Math.sin(3*phase));}}
 return out;
}
const near=(row,pitch,from,limit)=>{const seen=row.filter(([t,p])=>p!==null&&t>from+.12&&t<row.at(-1)[0]-.12);assert.ok(seen.length>10);for(const [t,p] of seen)assert.ok(Math.abs(p-pitch(t-from))<limit,`${t}: ${p} should be near ${pitch(t-from)}`);};
test('steady, flat and bent notes are measured within a few cents',()=>{
 const flat=()=>66.7,bend=t=>67-Math.min(1,t);
 const samples=sing([{from:.2,to:1.2,pitch:()=>60},{from:1.2,to:2.2,pitch:flat},{from:2.2,to:3.7,pitch:bend}],4);
 const heard=run(Listen.follow(samples,[{pitch:60,from:.2,to:1.2},{pitch:67,from:1.2,to:2.2},{pitch:67,from:2.2,to:3.7}],0));
 near(heard[0],()=>60,.2,.06);near(heard[1],flat,1.2,.08);near(heard[2],bend,2.2,.15);
});
test('two parts are measured at the same time, also in another key',()=>{
 const samples=sing([{from:0,to:1.5,pitch:()=>50},{from:0,to:1.5,pitch:()=>66.8}],2);
 const heard=run(Listen.follow(samples,[{pitch:48,from:0,to:1.5},{pitch:65,from:0,to:1.5}],2));
 near(heard[0],()=>50,0,.1);near(heard[1],()=>66.8,0,.1);
});
test('silence and a note far from the score leave the curve empty',()=>{
 const samples=sing([{from:0,to:1,pitch:()=>60},{from:1,to:2,pitch:()=>64}],3);
 const heard=run(Listen.follow(samples,[{pitch:60,from:0,to:1},{pitch:71,from:1.1,to:1.9},{pitch:60,from:2.2,to:2.9}],0));
 for(const row of heard.slice(1))assert.ok(row.filter(x=>x[1]!==null).length<=row.length*.15);
});
test('written events keep their place in the bar, with triplets and several voices',()=>{
 const abc='X:1\nM:4/4\nL:1/4\nK:C\nV:1\n(3CDE F2|G4|]\nV:2\nC,4|z2 G,2|]\n',places=[...Align.places(Plan.collect(ABC.parseOnly(abc)[0]).voices).values()];
 assert.deepEqual(places.map(p=>[p.measure,+p.at.toFixed(4)]),[[1,0],[1,.1667],[1,.3333],[1,.5],[2,0],[1,0],[2,0],[2,.5]]);
});
test('loudness and pitch names',()=>{
 const s=new Float32Array(Align.RATE).fill(.5,0,5000);
 assert.ok(Listen.loudness(s,.2,.5)>.95);assert.equal(Listen.loudness(s,.9,.5),0);
 assert.equal(Listen.name(60),'C4');assert.equal(Listen.name(70,true),'B♭4');assert.equal(Listen.name(66),'F♯4');
});
test('the bent example bends notes that exist',async()=>{
 const tune=JSON.parse(await readFile(new URL('../plugins/audiosuite-examples/src/tunes.json',import.meta.url),'utf8')).find(t=>t.reed);
 const form=Align.form(Plan.build(ABC,tune.abc,null)),notes=Align.notes(ABC.parseOnly(tune.abc)[0]);
 assert.equal(form.length,8);assert.ok(Object.keys(tune.reed).every(i=>notes[i]));
});
test('the played order can leave the written one, and the notes follow',()=>{
 const abc='X:1\nM:4/4\nL:1/4\nK:C\n|:C4|D4:|E4|]\n',plan=Plan.build(ABC,abc,null),written=Align.form(plan),order=written.map(b=>b.measure);
 assert.deepEqual(order,[1,2,1,2,3]);
 assert.deepEqual(Align.jump(order,order,2,3),[1,2,3]); // no repeat
 assert.deepEqual(Align.jump(order,order,4,1),[1,2,1,2,1,2,1,2,3]); // more repeats
 assert.deepEqual(Align.jump(order,order,5,1),[1,2,1,2,3,1,2,1,2,3]); // once more from the top
 const notes=Align.notes(ABC.parseOnly(abc)[0]),form=Align.played(plan,[1,2,3,1]);
 assert.deepEqual(Align.perform(notes,written,form).map(n=>[n.pitch,n.start]),[[60,0],[62,1],[64,2],[60,3]]);
 assert.deepEqual(Align.perform(notes,written,written).map(n=>n.pitch),[60,62,60,62,64]);
 assert.ok(Align.validOrder([1,3],plan));for(const bad of [null,[],[0],[4],['1'],[1.5]])assert.ok(!Align.validOrder(bad,plan));
});
