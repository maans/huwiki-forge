import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),R=load('$:/plugins/huwiki/audiosuite-abc/roll.js'),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js');
const M={ABC:load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Model:load('$:/plugins/huwiki/abc/editor-model.js'),Plan:load('$:/plugins/huwiki/abc/repeat-plan.js')};
const tune=(body,head='M:4/4\nL:1/8\nK:C')=>'X:1\n'+head+'\n'+body,body=s=>s.split('\n').slice(4).join('\n');
const read=s=>R.read(M,Align,s),id=(s,n)=>read(s).items.filter(x=>x.kind==='note')[n].id,rest=(s,n)=>read(s).items.filter(x=>x.kind==='rest')[n].id;
const midis=s=>read(s).items.filter(x=>x.kind==='note').map(x=>x.midi);
test('a note moves by step and by semitone, and is written as the key would',()=>{
 let s=tune('C2 E2 G2 c2|');assert.equal(body(R.move(M,Align,s,[id(s,1)],{steps:1}).source),'C2 F2 G2 c2|');
 assert.equal(body(R.move(M,Align,s,[id(s,1)],{semitones:-1}).source),'C2 _E2 G2 c2|');
 assert.equal(body(R.move(M,Align,s,[id(s,1)],{semitones:12}).source),'C2 e2 G2 c2|');
 s=tune('d2 e2 f2 g2|','M:4/4\nL:1/8\nK:D');assert.equal(body(R.move(M,Align,s,[id(s,1)],{steps:1}).source),'d2 f2 f2 g2|');
 assert.equal(body(R.move(M,Align,s,[id(s,1)],{semitones:1}).source),'d2 =f2 ^f2 g2|','the next f keeps its sound');
});
test('several notes move together, and nothing else changes its sound',()=>{
 const s=tune('^F2 F2 G2 F2|F4 z4|'),was=midis(s),r=R.move(M,Align,s,[id(s,0),id(s,2)],{semitones:-1});
 assert.deepEqual(midis(r.source),was.map((m,i)=>i===0||i===2?m-1:m));assert.equal(r.ids.length,2);
 assert.deepEqual(r.ids.map(i=>read(r.source).find(i).midi),[was[0]-1,was[2]-1]);
});
test('tied notes move as one, chords one tone at a time',()=>{
 let s=tune('C4 E4-|E4 [CEG]4|');let r=R.move(M,Align,s,[id(s,2)],{steps:1});assert.equal(body(r.source),'C4 F4-|F4 [CEG]4|');
 r=R.move(M,Align,s,[id(s,4)],{steps:1});assert.equal(body(r.source),'C4 E4-|E4 [CFG]4|');
});
test('a shorter note leaves a rest, and a longer one takes from what follows',()=>{
 const s=tune('C4 E2 G2|');
 assert.equal(body(R.length(M,Align,s,id(s,0),1/4).source),'C2 z2 E2 G2|');
 assert.equal(body(R.length(M,Align,s,id(s,0),3/8).source),'C3 z E2 G2|');
 assert.equal(body(R.length(M,Align,s,id(s,1),3/8).source),'C4 E3 G|','the next note begins later');
 let t=tune('C2 z2 E2 G2|');assert.equal(body(R.length(M,Align,t,id(t,0),1/2).source),'C4 E2 G2|');
 assert.equal(body(R.length(M,Align,t,id(t,0),3/8).source),'C3 z E2 G2|');
 assert.throws(()=>R.length(M,Align,s,id(s,2),1/2),/room/,'never across the bar line');
 assert.throws(()=>R.length(M,Align,s,id(s,1),1/2),/room/,'the next note is never lost');
 const beam=tune('c/d/e/f/ g2 a4|');assert.equal(body(R.length(M,Align,beam,id(beam,0),1/32).source),'c/4z/4d/e/f/ g2 a4|');
});
test('erased notes become rests, and chord symbols stay',()=>{
 let s=tune('"C"C2 E2 [CEG]4|');assert.equal(body(R.erase(M,Align,s,[id(s,0)]).source),'"C"z2 E2 [CEG]4|');
 assert.equal(body(R.erase(M,Align,s,[id(s,3)]).source),'"C"C2 E2 [CG]4|');
 assert.equal(body(R.erase(M,Align,s,[id(s,2),id(s,3)]).source),'"C"C2 E2 G4|');
 s=tune('^F2 F2 z4|');assert.equal(body(R.erase(M,Align,s,[id(s,0)]).source),'z2 ^F2 z4|');
 s=tune('C4 E4-|E4 z4|');assert.equal(body(R.erase(M,Align,s,[id(s,2)]).source),'C4 E4|z4 z4|');
});
test('small rests become one again, but never across a beat they would hide',()=>{
 const s=tune('C D z2 E z F2|');assert.equal(body(R.erase(M,Align,s,[id(s,0),id(s,1)]).source),'z4 E z F2|');
 assert.equal(body(R.erase(M,Align,s,[id(s,1)]).source),'C z z2 E z F2|');assert.equal(body(R.erase(M,Align,s,[id(s,2)]).source),'C D z2 z2 F2|');
 const c=tune('C2 "G"z2 E2 F2|');assert.equal(body(R.erase(M,Align,c,[id(c,0)]).source),'z2 "G"z2 E2 F2|');
});
test('a note is written anywhere in a rest',()=>{
 const s=tune('z8|C8|');let r=R.write(M,Align,s,rest(s,0),1/4,1/8,66);assert.equal(body(r.source),'z2 ^F z z4|C8|');
 assert.equal(read(r.source).find(r.ids[0]).midi,66);
 assert.equal(body(R.write(M,Align,s,rest(s,0),0,1,60).source),'C8|C8|');
 assert.throws(()=>R.write(M,Align,s,rest(s,0),3/4,1/2,60),/room/);
});
test('lyrics never move to another note, and triplets are left alone',()=>{
 const s=tune('C2 E2 G2 z2|\nw:en to tre');assert.throws(()=>R.erase(M,Align,s,[id(s,0)]),/lyrics/);assert.throws(()=>R.write(M,Align,s.replace('C2 E2','z2 E2').replace('en to tre','to tre'),rest(s.replace('C2 E2','z2 E2'),0),0,1/4,60),/lyrics/);
 assert.match(R.move(M,Align,s,[id(s,0)],{steps:1}).source,/D2 E2 G2 z2/);
 const t=tune('(3CDE F2 G4|');assert.throws(()=>R.length(M,Align,t,id(t,1),1/16),/tuplet/);assert.equal(body(R.move(M,Align,t,[id(t,1)],{steps:2}).source),'(3CFE F2 G4|');
});
test('bends follow their notes when others come and go',()=>{
 const b=[{key:'1.1',measure:1,at:0},{key:'1.2',measure:1,at:.25},{key:'1.3',measure:1,at:.5}],kept={};
 const less=[{key:'1.1',measure:1,at:.25},{key:'1.2',measure:1,at:.5}],out=R.carry({'1.1':'a','1.3':'c'},b,less,kept);
 assert.deepEqual(out,{'1.2':'c'});assert.deepEqual(R.carry(out,less,b,kept),{'1.3':'c','1.1':'a'});
});
test('hundreds of random changes keep every bar full and every other note as it was',()=>{
 let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%n;};
 const starts=[tune('c/d/e/f/ g2 "G7"a4|[CEG]2 z2 ^F2 F2-|F2 _B2 z/A/G/F/ E2|C8|]'),'X:1\nM:7/8\nL:1/8\nK:Gm\nV:1\n|:G2A B2 cd|d3 z2 fe:|\nV:2 clef=bass\n|:G,3 D,2 G,2|G,7:|\n',tune('A>B c2 (de) f2|.g2 !trill!a2 {b}c4|','M:4/4\nL:1/8\nK:Bb')];
 let done=0;const refused={};
 for(const first of starts){let s=first;
  for(let i=0;i<220;i++){
   const r=read(s),x=r.items[rnd(r.items.length)],bars=m=>{const o={};const seen={};for(const y of m.items){const k=y.voice+y.event.start;if(seen[k])continue;seen[k]=1;o[y.voice+'/'+y.measure]=Math.round(((o[y.voice+'/'+y.measure]||0)+y.length)*1e6)/1e6;}return o;};
   let next;try{const what=rnd(5);
    if(x.kind==='rest')next=R.write(M,Align,s,x.id,0,R.nearest(1/16<<rnd(3),1/32,x.length),55+rnd(25));
    else if(what===0)next=R.erase(M,Align,s,[x.id]);else if(what===1)next=R.length(M,Align,s,x.id,R.LENGTHS[1+rnd(8)]);
    else next=R.move(M,Align,s,[x.id],what===2?{steps:rnd(7)-3||1}:{semitones:rnd(11)-5||1});
   }catch(e){if(!e.roll)throw e;refused[e.message]=(refused[e.message]||0)+1;continue;}
   const now=read(next.source);assert.deepEqual(bars(now),bars(r),s+'\n->\n'+next.source);assert.equal((M.ABC.parseOnly(next.source)[0].warnings||[]).length,0,next.source);s=next.source;done++;
  }}
 assert.ok(done>300,'done '+done+' refused '+JSON.stringify(refused));console.log('# random changes',done,JSON.stringify(refused));
});
