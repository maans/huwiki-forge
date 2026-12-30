import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),at=p=>new URL('../'+p,import.meta.url),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js'),ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Plan=load('$:/plugins/huwiki/abc/repeat-plan.js');
const module={exports:{}};new Function('module','exports','require',readFileSync(at('plugins/transcribeabc-ai/src/voices.js'),'utf8'))(module,module.exports,load);const V=module.exports;
const abc=JSON.parse(readFileSync(at('plugins/transcribeabc-ai/src/tunes.json'),'utf8'))[0].abc,notes=Align.notes(ABC.parseOnly(abc)[0]),form=Align.form(Plan.build(ABC,abc,null)),lengths=form.map(f=>f.length);
// Plain decaying tones, so the right answer is known.
const spw=2.4,out=new Float32Array(Math.ceil((form.length*spw+2)*Align.RATE));
for(const n of notes){const d=n.duration*spw,f=440*2**((n.pitch-69)/12);for(let i=0;i<(d+.2)*Align.RATE;i++){const t=i/Align.RATE,e=Math.min(1,t/.008)*Math.exp(-t*1.1)*(t>d?Math.exp(-(t-d)*25):1);let v=0;for(let h=1;h<9;h++)if(f*h<5200)v+=Math.sin(2*Math.PI*f*h*t+h)/h**1.5;out[Math.round((.5+n.start*spw)*Align.RATE)+i]+=.15*e*v;}}
const work=V.listen(out);let state;while(!(state=work.next()).done);
const cells=V.cells(state.value,form.map(f=>({start:.5+f.start*spw,end:.5+(f.start+f.length)*spw,length:f.length})),8),info={key:'G',meter:'4/4',smallest:8,voices:3,title:'Test'};
test('nearly every note of three voices is heard where it begins',()=>{const found=notes.filter(n=>{const b=Math.floor(n.start+1e-6);return cells[b][Math.round((n.start-b)*8)].some(x=>x.pitch===n.pitch);}).length;assert.ok(found>=notes.length*.95,found+' of '+notes.length);});
test('the draft without a model fills every bar and gives a readable score',()=>{for(const voices of [2,3,4]){const draft=V.draft(cells,voices,'G');assert.deepEqual(V.problems(ABC,draft,cells,0,8,voices,8),[]);const tune=ABC.parseOnly(V.score({...info,voices},draft,lengths))[0];assert.ok(!tune.warnings,String(tune.warnings));}});
test('names of notes read back as the same pitch in every key',()=>{for(const key of ['C','G','Eb','F#m','Bb','Ddor','C#m','Gb'])for(let p=36;p<90;p++){const n=Align.notes(ABC.parseOnly(`X:1\nL:1/4\nK:${key}\n${V.name(p,key)}|\n`)[0]);assert.equal(n[0].pitch,p,key+' '+p);}});
test('an answer is read strictly',()=>{
 const good=V.read('Here:\n```json\n{"bars":[{"bar":2,"voices":["\\"Am\\"c4 A4","[K:C]z8|","A,8"]},{"bar":3,"voices":["c8"]}]}\n```',3);assert.deepEqual(good,{1:['"Am"c4 A4','z8','A,8']});
 assert.throws(()=>V.read('Sorry',3),/not-json/);assert.throws(()=>V.read('{"bars":[]}',3),/no-bars/);
 assert.equal(V.clean('c4\nT:x "<script>"d4 !trill!e'),'c4 x d4 e');assert.doesNotMatch(V.clean('<<macro>> {{x}} $:/a'),/[{}$]/);
});
test('wrong lengths are found, and the score is compared with the sound',()=>{
 assert.equal(V.units(ABC,'c4 [EG]2 (3abc',8),8);assert.equal(V.units(ABC,'',8),null);
 const bars=V.draft(cells,3,'G').slice();bars[2]=['c2','z8','A,8'];assert.deepEqual(V.problems(ABC,bars,cells,0,8,3,8).map(p=>[p.bar,p.voice,p.units]),[[2,0,2]]);assert.match(V.correction(V.problems(ABC,bars,cells,0,8,3,8)),/bar 3, voice 1: lasts 2 units, must last 8/);
 assert.ok(V.check(notes,cells,lengths,8).heard>=notes.length*.95);assert.deepEqual(V.check([{pitch:73,start:2,duration:.5}],cells,lengths,8).doubt,[3]);
});
test('the package is built, and the edition leaves TranscribeABC itself without AI',()=>{
 execFileSync(process.execPath,['scripts/build-transcribeabc-ai.mjs','--check'],{cwd:at('.')});
 assert.doesNotMatch(readFileSync(at('editions/transcribeabc/manifest.json'),'utf8'),/plugins\/ai\/|transcribeabc-ai/);
 const start=JSON.parse(readFileSync(at('editions/transcribeabc-ai/tiddlers/start.json'),'utf8'));for(const t of start){const en=/<%else%>([\s\S]*?)<%endif%>/.exec(t.text||'');if(en)assert.doesNotMatch(en[1].replace(/AudioSuite · Værksted/g,''),/[æøå]/i,t.title);}
});
