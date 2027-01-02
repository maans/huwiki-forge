import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),T=load('$:/plugins/huwiki/audiosuite-abc/transcribe.js'),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js'),ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Plan=load('$:/plugins/huwiki/abc/repeat-plan.js');
const run=work=>{let s;while(!(s=work.next()).done);return s.value;};
const score=abc=>({form:Align.form(Plan.build(ABC,abc,null)),notes:Align.notes(ABC.parseOnly(Align.steady(abc))[0])});
// Plain plucked tones made from ABC, so the right answer is known.
function sound(abc,tempo=()=>100){
 const {form,notes}=score(abc);let t=.4;const bars=form.map((f,i)=>{const start=t;t+=f.length*240/tempo(i+1);return start;});bars.push(t);
 const time=x=>{let i=0;while(i+1<form.length&&form[i+1].start<=x+1e-6)i++;return bars[i]+(x-form[i].start)/form[i].length*(bars[i+1]-bars[i]);};
 const out=new Float32Array(Math.ceil((t+.5)*Align.RATE));
 for(const n of notes){const a=time(n.start),b=time(n.start+n.duration),f=440*2**((n.pitch-69)/12);for(let i=Math.floor(a*Align.RATE);i<b*Align.RATE;i++){const x=i/Align.RATE-a,e=Math.min(1,x/.01)*Math.exp(-x*1.2)*Math.min(1,(b-i/Align.RATE)/.03);for(let h=1;h<6;h++)out[i]+=.2/h*e*Math.sin(2*Math.PI*f*h*x);}}
 return {samples:out,bars:bars.slice(0,-1)};
}
const plain=abc=>score(abc).notes.map(n=>[n.pitch,+n.start.toFixed(3),+n.duration.toFixed(3)].join(' '));
const head=(m,k,l='1/4')=>`X:1\nM:${m}\nL:${l}\nK:${k}\n`;
const same=(abc,options={},tempo)=>{const s=sound(abc,tempo),r=T.write(run(T.notes(s.samples)),typeof options==='function'?options(s.bars):options);assert.deepEqual(plain(r.abc),plain(abc),r.abc);assert.ok(!ABC.parseOnly(r.abc)[0].warnings,r.abc);return {...r,real:s.bars};};
test('a waltz is written with its meter, key and bar times',()=>{const r=same(head('3/4','F')+'F A c|c2 A|B G E|F3|A c f|e2 c|d B G|F3|]\n');assert.match(r.abc,/^M:3\/4$/m);assert.match(r.abc,/^K:F$/m);r.marks.forEach((m,i)=>assert.ok(Math.abs(m.time-r.real[i])<.1));});
test('a new meter along the way is found',()=>{const r=same(head('4/4','C')+'C E G E|F A c2|G E D C|D2 G2|C E G E|F A c2|G F E D|C4|[M:3/4]c2 G|A2 F|G2 E|D2 G|c2 G|A2 F|G E D|C3|]\n');assert.equal(r.bars.findIndex(b=>b.meter==='3/4'),8);});
test('a new key along the way is found',()=>{const r=same(head('4/4','C')+'C E G E|F A c2|G E D C|D2 G2|C E G E|F A c2|G F E D|C4|[K:A]A c e c|d f e2|c B A c|B2 e2|A c e c|d f e2|d c B G|A4|]\n');assert.equal(r.bars.findIndex(b=>b.key==='A'),8);});
test('a sudden new speed is written when the bars are marked',()=>{const r=same(head('4/4','G')+'G B d B|c e d2|B A G B|A2 D2|G B d B|c e d2|B A G A|G4|G B d B|c e d2|B A G B|A2 D2|G B d B|c e d2|B A G A|G4|]\n',bars=>({bars}),b=>b>8?126:92);assert.equal(r.bars.filter(b=>b.bpm).length,1);assert.ok(Math.abs(r.bars[8].bpm-126)<5);});
test('marked bars tell 6/8 from 3/4',()=>{const r=same(head('6/8','D','1/8')+'D2F A2F|G2B A3|F2A d2A|B2A F3|D2F A2F|GAB A2F|E2F G2E|D3 D3|]\n',bars=>({bars}),()=>160);assert.match(r.abc,/^M:6\/8$/m);});
test('an upbeat gets a short first bar',()=>{const r=same(head('4/4','G')+'D|G2 B2|A G E D|G2 B2|A3 D|G2 B2|d c A F|G2 E2|D3|]\n');assert.equal(r.marks.length,9);});
for(const [pickup,beats] of [['D',1],['G A',2],['G A B',3]])test('tapping from bar 1 keeps a pickup of '+beats+' before bar 1',()=>{
 const tune=head('4/4','G')+pickup+'|G2 B2|A G E D|G2 B2|A3 D|G2 B2|d c A F|G2 E2|D4|]\n',s=sound(tune),r=T.write(run(T.notes(s.samples)),{bars:s.bars.slice(1)});
 const plan=Plan.build(ABC,r.abc,null);assert.equal(Align.pickup(plan),1,r.abc);assert.ok(Math.abs(plan.written[0].duration-beats/4)<1e-6,r.abc);assert.equal(r.bars[0].pickup,true);
 assert.ok(Math.abs(r.marks[1].time-s.bars[1])<.05,'bar 1 is where the first press was');
});
test('one shown beat moves the bar lines',()=>{const s=sound(head('4/4','G')+'G A B G|G A B G|B c d2|B c d2|G D G2|G D G2|]\n'),h=run(T.notes(s.samples)),r=T.write(h,{meter:'4/4',begins:[{time:s.bars[1]+.05+240/100/4,at:1}]});assert.ok(r.marks.some(m=>Math.abs(m.time-s.bars[1]-.6)<.1));});
test('the choices win over what was heard, also along the way',()=>{
 const h=run(T.notes(sound(head('4/4','C')+'C E G E|F A c2|G E D C|D2 G2|C E G E|F A c2|G F E D|C4|]\n').samples)),r=T.write(h,{meter:'2/4',key:'Eb',smallest:16,changes:[{bar:5,meter:'3/4'},{bar:7,key:'Am'}]});
 assert.match(r.abc,/^M:2\/4\nL:1\/16$/m);assert.match(r.abc,/^K:Eb$/m);assert.equal(r.bars[4].meter,'3/4');assert.equal(r.bars[6].key,'Am');assert.ok(!ABC.parseOnly(r.abc)[0].warnings);
 assert.equal(score(r.abc).notes.length,h.notes.length);
});
test('the choices are kept as readable lines',()=>{
 const text='meter: 3/4\nkey: Em\nsmallest: 1/16\ntempo: half\nbegins: 4.2, 9.61 on 3\nfrom: 4.2\nto: 31.5\nbars: 0.22 2.06 3.974\nbar 9: 6/8\nbar 17: 4/4 G';
 assert.equal(T.format(T.parse(text)),text);assert.deepEqual(T.parse('nonsense\nmeter: 99/1\nbar 0: G\nbar 3: x'),{changes:[]});
});
test('silence and a single tone do not break anything',()=>{
 assert.throws(()=>run(T.notes(new Float32Array(Align.RATE*2))),/silent/);
 const s=new Float32Array(Align.RATE*2);for(let i=0;i<s.length;i++)s[i]=.3*Math.sin(2*Math.PI*440*i/Align.RATE);
 const r=T.write(run(T.notes(s)),{});assert.equal(r.count,1);assert.ok(score(r.abc).notes.length>=1);
});
test('a written new speed does not change the lengths of the notes',()=>{const a=head('4/4','C')+'C D E F|[Q:1/4=180]G A B c|]\n';assert.equal(Align.steady(a).length,a.length);assert.deepEqual(score(a).notes.map(n=>n.duration),new Array(8).fill(.25));});

const UNEVEN={
 '(2+2+3)/8':[head('7/8','Dm','1/8')+'D2F2A2A|B2A2G2F|E2F2G2E|F2D2D3|D2F2A2A|B2A2G2F|E2G2F2E|D4 D3|]\n',140],
 '(3+2+2)/8':[head('7/8','G','1/8')+'G2A B2d2|c2B A2G2|A2B c2A2|B3 G4|G2A B2d2|e2d c2B2|A2B A2F2|G3 G4|]\n',130],
 '(2+3)/8':[head('5/8','Am','1/8')+'A2c2B|A2G2E|A2B2c|B2 A3|A2c2B|A2G2E|G2A2B|A2 A3|]\n',120],
 '(2+2+2+3)/8':[head('9/8','Am','1/8')+'A2B2c2d2c|B2A2G2B3|A2B2c2e2d|c2B2A2A3|A2B2c2d2c|B2A2G2B3|e2d2c2B2G|A2A2A2A3|]\n',140],
};
for(const [meter,[abc,tempo]] of Object.entries(UNEVEN))test('uneven beats are found and divided: '+meter,()=>{
 const s=sound(abc,()=>tempo),h=run(T.notes(s.samples));
 for(const options of [{},{bars:s.bars},{meter}]){const r=T.write(h,options);assert.equal(r.bars[0].meter,meter,JSON.stringify(Object.keys(options)));assert.deepEqual(plain(r.abc),plain(abc),r.abc);assert.equal(r.unit,'1/8');}
});
test('a named division is written, and an even tune does not become uneven',()=>{
 const s=sound(UNEVEN['(2+2+3)/8'][0],()=>140),r=T.write(run(T.notes(s.samples)),{meter:'(3+2+2)/8'});assert.match(r.abc,/^M:\(3\+2\+2\)\/8$/m);
 const w=T.write(run(T.notes(s.samples)),{meter:'7/8'});assert.match(w.abc,/^M:7\/8$/m);assert.match(w.abc,/^Q:1\/8=/m);
 const even=T.write(run(T.notes(sound(head('6/8','D','1/8')+'D2F A2F|G2B A3|F2A d2A|B2A F3|D2F A2F|GAB A2F|E2F G2E|D3 D3|]\n',()=>160).samples)),{});assert.equal(even.bars[0].meter,'6/8');
});
test('uneven and even meters can follow each other',()=>{
 const h=run(T.notes(sound(UNEVEN['(2+2+3)/8'][0],()=>140).samples)),r=T.write(h,{meter:'(2+2+3)/8',changes:[{bar:3,meter:'4/4'},{bar:4,meter:'(2+2+3)/8'}]});
 assert.deepEqual(r.bars.slice(0,4).map(b=>b.meter),['(2+2+3)/8','(2+2+3)/8','4/4','(2+2+3)/8']);assert.ok(!ABC.parseOnly(r.abc)[0].warnings);
 const lengths=score(r.abc).form.slice(0,4).map(f=>f.length*8);assert.deepEqual(lengths,[7,7,8,7]);
});
test('the raised seventh in minor keeps its letter',()=>{const r=T.write({notes:[67,66,63,62].map((pitch,i)=>({pitch,from:.5+i*.6,to:1.1+i*.6,level:1,struck:true})),seconds:4},{key:'Gm',meter:'4/4'});assert.match(r.abc,/\^F/);assert.doesNotMatch(r.abc,/_G/);});

test('a tune can begin with a rest: the first note is given its place',()=>{
 for(const [meter,abc,at] of [['4/4',head('4/4','G')+'z G A B|c2 B2|A G F G|A4|z G A B|c2 B2|A G F A|G4|]\n',3],['(3+2+2)/8',head('7/8','Gm','1/8')+'z3 G2B2|A2G F2G2|B2A G2F2|G3 G4|z3 G2B2|A2G F2G2|B2A G2A2|G3 G4|]\n',4]]){
  const s=sound(abc,()=>110),h=run(T.notes(s.samples)),r=T.write(h,{meter,begins:[{time:h.notes[0].from,at}]});assert.deepEqual(plain(r.abc),plain(abc),r.abc);
 }
});
test('the notes can begin later than the recording',()=>{const abc=head('4/4','G')+'G A B G|G A B G|B c d2|B c d2|G D G2|G D G2|]\n',s=sound(abc),r=T.write(run(T.notes(s.samples)),{meter:'4/4',from:s.bars[2],begins:[{time:s.bars[2],at:1}]});assert.equal(r.bars.length,4);assert.ok(Math.abs(r.marks[0].time-s.bars[2])<.1);});
test('two shown notes keep whole bars between them',()=>{const abc=UNEVEN['(3+2+2)/8'][0],s=sound(abc,()=>130),h=run(T.notes(s.samples)),r=T.write(h,{meter:'(3+2+2)/8',begins:[{time:s.bars[0],at:1},{time:s.bars[6],at:1}]});assert.deepEqual(plain(r.abc),plain(abc));});
test('one uneven note does not turn the whole tune into semiquavers, several do',()=>{
 const make=list=>({seconds:9,notes:list.map((t,i)=>({pitch:[60,64,67,65][i%4],from:1+t*.5,to:1+(list[i+1]??t+1)*.5,level:1,struck:true}))}),bars=[1,3,5,7];
 assert.match(T.write(make([0,1,2,3,4,5,6.27,7,8,9,10,11,12]),{meter:'4/4',bars}).abc,/^L:1\/8$/m);
 assert.match(T.write(make([0,.75,1,2,2.75,3,4,4.75,5,6,6.25,7,8]),{meter:'4/4',bars}).abc,/^L:1\/16$/m);
});

const DANCE=head('4/4','G')+"G/A/B/G/ A/B/c/A/|B/c/d/B/ c2|d/c/B/A/ G/B/d/B/|A2 G2|G/A/B/G/ A/B/c/A/|B/c/d/B/ c2|d/c/B/A/ G/A/G/F/|G4|G/A/B/G/ A/B/c/A/|B/c/d/B/ c2|d/c/B/A/ G/B/d/B/|A2 G2|]\n";
test('a tempo that falls, rises or changes is followed without help',()=>{for(const tempo of [b=>110-35*(b-1)/11,b=>85+45*(b-1)/11,b=>b<7?90:120])same(DANCE,{},tempo);});
test('beats pressed by a person explain a tempo that sways, also when they are not exact',()=>{
 for(const tempo of [b=>100*(b%2?1.18:.82),b=>b<10?100:100-15*(b-9),b=>b<7?100:72]){
  const press=bars=>({beats:bars.map((t,i)=>[0,1,2,3].map(q=>t+((bars[i+1]??t+240/tempo(i+1))-t)*q/4+(((i*7+q*5)%9)-4)*.006))}),r=same(DANCE,press,tempo);assert.match(r.abc,/^M:4\/4$/m);
 }
 const waltz=head('3/4','F')+'F A c|c2 A|B G E|F3|A c f|e2 c|d B G|F3|]\n';assert.match(same(waltz,bars=>({beats:bars.map((t,i)=>[0,1,2].map(q=>t+q*.6))})).abc,/^M:3\/4$/m);
 const s=sound(UNEVEN['(2+2+3)/8'][0],()=>140),e=60/140/2,r=T.write(run(T.notes(s.samples)),{meter:'(2+2+3)/8',beats:s.bars.map(t=>[t,t+2*e,t+4*e])});assert.deepEqual(plain(r.abc),plain(UNEVEN['(2+2+3)/8'][0]),r.abc);
 const text='meter: 4/4\nbeats: 0.4 1 1.6 2.2 | 2.8 3.4';assert.equal(T.format(T.parse(text)),text);
});
test('beats pressed without counting bars tell the meter themselves',()=>{
 const tunes=JSON.parse(readFileSync(new URL('../plugins/transcribeabc-examples/src/tunes.json',import.meta.url),'utf8'));
 const cases=[[tunes.find(t=>t.id==='slow-wave').abc,4,''],[tunes.find(t=>t.id==='canal-walk').abc,4,''],[head('3/4','F')+'F A c|c2 A|B G E|F3|A c f|e2 c|d B G|F3|]\n',3,''],[head('4/4','C')+'C E G E|F A c2|G E D C|D2 G2|C E G E|F A c2|G F E D|C4|]\n',4,''],[head('3/4','G')+'G2 B|d2 B|c B A|B3|G2 B|d2 e|d B A|G3|]\n',3,''],[head('6/8','D','1/8')+'D2F A2F|G2B A3|F2A d2A|B2A F3|D2F A2F|GAB A2F|E2F G2E|D3 D3|]\n',2,'6/8'],[head('9/8','G','1/8')+'G2B d2B A3|G2B d2e d3|G2B d2B A2G|E2F G2A B3|G2B d2B A3|G2B d2e d3|e2d B2G A2F|G3 G3 G3|]\n',3,'9/8']];
 for(const [abc,n,meter] of cases){
  const tempo=b=>meter?160:b%2?104:72,s=sound(abc,tempo),length=score(abc).form[0].length,beats=[];
  s.bars.forEach((t,i)=>{const next=s.bars[i+1]??t+length*240/tempo(i+1);for(let q=0;q<n;q++)beats.push(t+(next-t)*q/n+((i*7+q*5)%9-4)*.005);});
  const heard=run(T.notes(s.samples)),r=T.count(heard,beats);assert.equal(r.bars[0].length,n,abc);assert.equal(r.meter,meter,abc);
  assert.deepEqual(plain(T.write(heard,{beats:r.bars,...(meter?{meter}:{})}).abc),plain(abc),abc);
 }
});
