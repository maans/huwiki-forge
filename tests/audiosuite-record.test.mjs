import test from 'node:test';
import assert from 'node:assert/strict';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),R=load('$:/plugins/huwiki/audiosuite-abc/record.js'),T=load('$:/plugins/huwiki/audiosuite-abc/transcribe.js');
test('the metronome follows the meter, also with uneven beats',()=>{
 const four=R.meter('4/4',120);assert.deepEqual([four.step,four.ticks,four.bar,four.quaver],[.5,[2,1,1,1],2,.25]);
 const seven=R.meter('(3+2+2)/8',240);assert.deepEqual([seven.step,seven.ticks,seven.bar,seven.unit],[.25,[2,0,0,1,0,1,0],1.75,'1/8']);
 const six=R.meter('6/8',60);assert.deepEqual([six.ticks.length,six.bar],[2,2]);assert.ok(Math.abs(six.quaver-1/3)<1e-9);assert.equal(R.meter('7/8',200).ticks.length,7);
});
test('tapping gives the tempo, and one slip does not matter',()=>{assert.equal(R.tap([0]),null);assert.equal(R.tap([0,.5,1,1.5,2.2,2.7]),120);});
test('silence is found at both ends, and a knock is not music',()=>{
 const rate=8000,s=new Float32Array(rate*6);for(let i=rate*2;i<rate*4;i++)s[i]=.4*Math.sin(i*.3);for(let i=4000;i<4080;i++)s[i]=.8;for(let i=0;i<s.length;i++)s[i]+=.002*Math.sin(i*1.7);
 const [a,b]=R.sounding(s,rate);assert.ok(a>1.7&&a<2,String(a));assert.ok(b>4&&b<4.4,String(b));assert.deepEqual(R.sounding(new Float32Array(rate),rate),[0,1]);
});
test('a cut has the right length and is written as a sound file',()=>{
 const s=new Float32Array(1000).fill(.5),c=R.cut([s,s],100,2,5);assert.equal(c.length,300);assert.ok(Math.abs(c[150]-.5)<1e-6);assert.equal(R.cut([s],1000,0,1)[0],.5);
 const w=new DataView(R.wav(c,32000));assert.equal(w.byteLength,44+600);assert.equal(w.getUint32(24,true),32000);assert.ok(Math.abs(w.getInt16(44+300,true)-16383)<2);
});
const play=(at,late)=>at.map(([beat,length,pitch],i)=>({pitch,from:late+beat*.5+(i%3-1)*.012,to:late+(beat+length)*.5,level:1,struck:true}));
test('notes played to the metronome begin with the rest that was there',()=>{
 // 4/4 at 120. The first bar begins with two beats of rest. The player is 60 ms late.
 const notes=play([[2,1,67],[3,1,69],[4,2,71],[6,1,69],[7,1,67],[8,4,67]],1.06),m=R.meter('4/4',120),b=R.bars(1,m,notes,notes.at(-1).to);
 assert.ok(Math.abs(b.late-.06)<.02,String(b.late));assert.ok(Math.abs(b.bars[0]-1.06)<.02);
 const r=T.write({notes,seconds:8},{meter:'4/4',bars:b.bars,smallest:8});assert.match(r.abc,/\nz4 G2 A2 \| B4 A2 G2 \| G8 \|\]/);
});
test('an upbeat played in the count-in gets a short first bar',()=>{
 const notes=play([[-1,1,62],[0,2,67],[2,2,71],[4,1,69],[5,1,67],[6,2,64]],3),m=R.meter('4/4',120),b=R.bars(3,m,notes,notes.at(-1).to),r=T.write({notes,seconds:8},{meter:'4/4',bars:b.bars,smallest:8});
 assert.match(r.abc,/\nD2 \| G4 B4 \| A2 G2 E4 \|\]/,r.abc);
});
test('free playing leaves the metronome where it was',()=>{const notes=[0,.37,.81,1.3,1.62,2.19,2.5,3.1].map(t=>({pitch:60,from:t,to:t+.2}));assert.ok(Math.abs(R.bars(0,R.meter('4/4',100),notes,3).late)<.12);});
test('a cut just after the first beat keeps the bars',()=>{
 const notes=play([[0,1,60],[1,1,62],[2,1,64],[3,1,65],[4,1,67],[5,1,65],[6,1,64],[7,1,62],[8,4,60]],0),m=R.meter('4/4',120),b=R.bars(-.09,m,notes,notes.at(-1).to);
 assert.ok(b.bars[0]<.05&&b.bars[1]>1.8,JSON.stringify(b.bars));const o=T.parse(T.format({changes:[],meter:'4/4',bars:b.bars}));
 assert.match(T.write({notes,seconds:6.2},o).abc,/\nC2 D2 E2 F2 \| G2 F2 E2 D2 \| C8 \|\]/);
});
test('music that began in the count-in keeps the beat of the metronome',()=>{
 const at=[];for(let i=0;i<20;i++)at.push([i-4+.5,1,[60,62,64,65,67][i%5]]);const notes=play(at,2.3),m=R.meter('4/4',120),b=R.bars(2.3,m,notes,notes.at(-1).to),r=T.write({notes,seconds:13},{meter:'4/4',key:'C',bars:b.bars,smallest:8});
 // Every note lies between two beats, before the first bar line as well as after.
 const bars=r.abc.split('\n').slice(6).join(' ').split('|');for(const l of bars.slice(1,4))assert.match(l,/^ [A-G] [A-G]2 [A-G]- [A-G] [A-G]2 [A-G]- $/,r.abc);
});
test('the sound of a film is matched with the recording',()=>{
 const music=(rate,late)=>{const s=new Float32Array(rate*6);[.3,.9,1.2,2.1,2.4,3.3,4.4].forEach((t,k)=>{for(let i=0;i<rate*.25;i++){const at=Math.round((t+late)*rate)+i;if(at>=0&&at<s.length)s[at]=.4*Math.exp(-i/rate*9)*Math.sin(i/rate*2*Math.PI*(220+k*30));}});return s;};
 for(const late of [0,.18,-.12,1.4])assert.ok(Math.abs(R.lag(music(48000,.2),48000,music(44100,.2+late),44100)-late)<.011,String(late));
 assert.ok(Math.abs(R.lag(new Float32Array(48000),48000,new Float32Array(48000),48000))<=2);
});
