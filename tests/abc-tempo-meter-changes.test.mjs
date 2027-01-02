import test from 'node:test';
import assert from 'node:assert/strict';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
// A new tempo, or one bar of another length, must not silence or flatten the band.
const load=await abcModules(),abc='$:/plugins/huwiki/abc/',ABC=load(abc+'vendor/abcjs.js'),Band=load(abc+'accompaniment.js');
const A='"C"C2E2G2E2|"Am"A2c2e2c2|"F"F2A2c2A2|"G7"G2B2d2B2|',head=(r='')=>`X:1\nT:Test\n${r}M:4/4\nL:1/8\nQ:1/4=120\nK:C\n`;
const make=(source,style,extra={},fields={})=>Band.prepare(ABC,ABC.parseOnly(source)[0],source,{enabled:true,style,variation:0,...extra},false,fields);
const near=(a,b)=>Math.abs(a-b)<.003;
const same=(got,want,clock,name)=>{for(const p of want){const q=got.find(x=>x.name===p.name);assert.ok(q,name+' '+p.name);assert.equal(q.notes.length,p.notes.length,name+' '+p.name);
 p.notes.forEach((n,i)=>{assert.ok(near(q.notes[i].start,clock(n.start)),`${name} ${p.name} ${i}: ${q.notes[i].start} / ${clock(n.start)}`);assert.equal(q.notes[i].pitch,n.pitch);});}};
// 120, then 60: the last four bars take twice the time. Track times are in the first tempo.
const slow=t=>t<=4?t:4+(t-4)*2;
for(const style of ['auto','pop','swing','bossa','samba','jazzballad','reggae','waltz'])test(style+' follows a new tempo',()=>{
 for(const change of ['[Q:1/4=60]','\nQ:1/4=60\n']){
  const r=make(head()+A+change+A+'|]\n',style),plain=make(head()+A+(change[0]==='['?'':'\n')+A+'|]\n',style);
  assert.equal(r.message,'');assert.ok(r.parts.length>1);same(r.parts,plain.parts,slow,style);
  const sequence=r.tune.setUpAudio({});assert.ok(sequence.tracks.length>r.parts.length,'the band is in the sound');assert.ok(near(sequence.totalDuration,12));
 }
});
test('a repeat goes back to its own tempo',()=>{
 const body='|:'+A+'[Q:1/4=60]'+A.slice(0,-1)+':|\n',r=make(head()+body,'pop'),plain=make(head()+body.replace(/\[Q[^\]]*\]/,''),'pop');
 same(r.parts,plain.parts,t=>t<=8?slow(t):12+slow(t-8),'repeat');
});
test('the metronome follows a new tempo',()=>{
 const r=make(head()+A+'[Q:1/4=60]'+A+'|]\n','pop',{enabled:false,metronome:true}),m=r.parts.find(p=>p.name==='Metronom');
 assert.ok(near(m.notes.find(n=>n.start>4.1).start,4.5));
});
for(const [meter,bar,length] of [['2/4','"F"F2A2|',.5],['3/4','"F"F2A2c2|',.75],['6/4','"F"F2A2c2 F2A2c2|',1.5]])for(const style of ['pop','swing','bossa','samba','jazzballad','slowjazzballad','piazzolla-tango'])
 test(`${style} keeps its groove around one bar of ${meter}`,()=>{
  const r=make(head()+A+`[M:${meter}]${bar}[M:4/4]`+A+A+'|]\n',style,{form:'NONE'}),plain=make(head()+A+A+'|]\n',style,{form:'NONE'});
  assert.equal(r.message,'');assert.equal(r.detectedStyle,style);
  for(const p of plain.parts){const q=r.parts.find(x=>x.name===p.name),first=p.notes.filter(n=>n.start<3.7).map(n=>n.start),got=q.notes.filter(n=>n.start<3.7).map(n=>n.start);
   assert.equal(got.length,first.length,p.name);first.forEach((t,i)=>assert.ok(near(t,got[i]),p.name));
   assert.ok(q.notes.some(n=>n.start>=4-.003&&n.start<4+length),p.name+' plays in the other bar');
   // The next bar begins on its own first beat.
   const on=p.notes.some(n=>near(n.start,0));if(on&&p.name!=='Akkorder')assert.ok(q.notes.some(n=>near(n.start,4+length)),p.name+' after');
   assert.ok(q.notes.every(n=>n.start>=0&&n.start+n.duration<=12+length+.3));}
 });
test('a swing tune with one short bar is still swing by itself',()=>{
 assert.equal(make(head('R:Medium swing\n')+A+'[M:2/4]"F"F2A2|[M:4/4]'+A+A+'|]\n','auto').detectedStyle,'swing');
 assert.equal(make(head('R:Bossa nova\n')+A+'[M:2/4]"F"F2A2|[M:4/4]'+A+A+'|]\n','auto').detectedStyle,'bossa');
});
test('a new tempo and a short bar together, after a pickup',()=>{
 const body=q=>'G2|'+A+'[M:2/4]"F"F2A2|[M:4/4]'+q+A+A+'|]\n',r=make(head()+body('[Q:1/4=90]'),'bossa'),plain=make(head()+body(''),'bossa');
 same(r.parts,plain.parts,t=>t<=4.75?t:4.75+(t-4.75)*120/90,'both');assert.ok(!r.parts.some(p=>p.notes.some(n=>n.start<.249)));
});
