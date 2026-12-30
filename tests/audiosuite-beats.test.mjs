import test from 'node:test';
import assert from 'node:assert/strict';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),A=load('$:/plugins/huwiki/audiosuite-abc/align.js'),near=(a,b,d=1e-6)=>assert.ok(Math.abs(a-b)<=d,a+' is not '+b);
const form=[0,1,2,3].map(i=>({measure:i+1,start:i,length:1}));
test('beats inside a bar bend the time there and nowhere else',()=>{
 const marks=[{time:0,measure:1,visit:0},{time:2,measure:2,visit:1},{time:2.5,measure:2,visit:1,beat:2,part:.25},{time:3.2,measure:2,visit:1,beat:3,part:.5},{time:4.2,measure:2,visit:1,beat:4,part:.75},{time:6,measure:3,visit:2}];
 const bars=A.bars(marks,form,2,12);near(bars[1].start,2);near(bars[1].end,6);near(A.time(bars,form,1.5,1),3.2);near(A.time(bars,form,1.625,1),3.7);near(A.time(bars,form,.5,0),1);
 for(const at of [0,.1,.25,.4,.7,.99])near(A.within(bars[1],1,A.moment(bars[1],1,at)),at);
 near(bars[3].start,10,1e-6);assert.equal(A.downbeats(marks,form).length,3,'older code still sees the bars');
});
test('small unevenness is smoothed, and a real slowing down is kept',()=>{
 const jitter=[.02,-.025,.018,-.02,.03,-.015,.02,-.03,.01,-.02,.025,-.01],steady=jitter.map((j,i)=>({at:i/4,time:i*.5+j})),out=A.even(steady);
 const rough=l=>Math.sqrt(l.reduce((n,t,i)=>n+(t-i*.5)**2,0)/l.length);assert.ok(rough(out)<rough(steady.map(t=>t.time))*.6,rough(out)+' '+rough(steady.map(t=>t.time)));
 const slow=[0,.5,1,1.5,2.05,2.75,3.6,4.7,6.1].map((time,i)=>({at:i/4,time})),kept=A.even(slow);kept.forEach((t,i)=>near(t,slow[i].time,.0451));
 const hold=[0,.5,1,1.5,3.5,4,4.5,5].map((time,i)=>({at:i/4,time}));A.even(hold).forEach((t,i)=>near(t,hold[i].time,1e-9));
});
test('what is pressed follows the metre',()=>{
 assert.deepEqual(A.presses(1,.25,'bar'),[0]);assert.deepEqual(A.presses(1,.25,'beat'),[0,.25,.5,.75]);assert.deepEqual(A.presses(.5,.25,'beat'),[0,.25]);
 assert.deepEqual(A.presses(7/8,.125,'3+2+2'),[0,.375,.625]);assert.deepEqual(A.presses(1,.125,'3+2+2'),[0,.25,.5,.75],'another metre on the way');
});
