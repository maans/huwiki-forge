import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),at=p=>new URL('../'+p,import.meta.url),read=p=>readFileSync(at(p),'utf8');
const mine={};const need=t=>mine[t]||load(t),one=(title,path)=>{const module={exports:{}};new Function('module','exports','require',read(path))(module,module.exports,need);return mine[title]=module.exports;};
const Transcribe=one('$:/plugins/huwiki/audiosuite-abc/transcribe.js','plugins/audiosuite-abc/src/transcribe.js'),Hear=one('$:/plugins/huwiki/leadsheet/hear.js','plugins/leadsheet/src/hear.js'),Lead=one('$:/plugins/huwiki/leadsheet/lead.js','plugins/leadsheet/src/lead.js');
const ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js'),weights=Hear.weights(read('plugins/leadsheet/src/basic-pitch-weights.txt').trim());
const run=work=>{let s;while(!(s=work.next()).done);return s.value;};
// Decaying tones with overtones, 11025 a second. list: [time, seconds, pitch, level]
const sound=(list,seconds)=>{const R=11025,out=new Float32Array(Math.ceil(seconds*R));for(const [t,d,p,l] of list){const f=440*2**((p-69)/12);for(let i=0;i<(d+.1)*R;i++){const x=i/R,e=Math.min(1,x/.006)*Math.exp(-x*1.4)*(x>d?Math.exp(-(x-d)*30):1);let v=0;for(let h=1;h<7&&h*f<5000;h++)v+=Math.sin(2*Math.PI*f*h*x)/h**1.5;const n=Math.round(t*R)+i;if(n<out.length)out[n]+=v*e*l*.12;}}return out;};
// Eight bars in F at 100 beats a minute: a melody, chords after the beat, a bass.
const beat=.6,lead=.5,chords=[[5,'F',[65,69,60]],[2,'Dm',[65,69,62]],[10,'Bb',[65,58,62]],[0,'C',[64,67,60]],[9,'F/A',[65,60]],[10,'Bb',[65,58,62]],[0,'C7',[64,58,60]],[5,'F',[65,69,60]]],tune=[[77,79,81,84],[86,84,81,77],[82,86,84,82],[79,76,79,84],[81,84,81,77],[82,84,86,82],[82,79,76,79],[77]],played=[];
chords.forEach(([root,,inner],b)=>{const t=lead+b*4*beat;tune[b].forEach((p,i)=>played.push([t+i*beat,tune[b].length===1?3.5*beat:beat*.95,p,1]));played.push([t,1.9*beat,36+(root+(root<4?12:0)),1.1],[t+2*beat,1.9*beat,b===7?41:36+(root+(root<4?12:0)),1]);for(const k of [1,3])for(const p of inner)played.push([t+k*beat,beat*.8,p,.55]);});
const rows=run(Hear.listen(weights,Hear.twice(sound(played,lead+32*beat+1)))),heard=Lead.hear(rows);
const names=r=>r.chords.map(c=>c.text).join(' '),notes=(abc,part)=>Align.notes(ABC.parseOnly(abc)[0]).filter(n=>part===undefined||n.part===part);
test('the network gives the same with and without WebAssembly',()=>{
 const x=new Float32Array(43844);for(let i=0;i<x.length;i++)x[i]=.3*Math.sin(2*Math.PI*440*i/22050)*Math.exp(-i/22050);
 assert.ok(Hear.fast());const a=run(Hear.listen(weights,x));Hear.plain(true);let b;try{b=run(Hear.listen(weights,x));}finally{Hear.plain(false);}
 let far=0;a.note.forEach((r,i)=>r.forEach((v,k)=>{far=Math.max(far,Math.abs(v-b.note[i][k]));}));assert.ok(far<1e-3,String(far));
 const top=a.note[20];assert.equal(top.indexOf(Math.max(...top))+21,69);
});
test('a melody with chord symbols is written with bars and key',()=>{
 const r=Lead.write(heard,{what:'lead',title:'Test'},Transcribe),parsed=ABC.parseOnly(r.abc)[0];assert.equal(parsed.warnings,undefined);
 assert.match(r.abc,/^M:4\/4$/m);assert.match(r.abc,/^K:F$/m);assert.equal(r.marks.length,8);assert.ok(Math.abs(r.marks[0].time-lead)<.06);
 const got=notes(r.abc),want=tune.flatMap((b,i)=>b.map((p,k)=>p+'@'+(i+k/4)));assert.ok(got.filter(n=>want.includes(n.pitch+'@'+n.start)).length>=want.length*.85,r.abc);
 assert.match(names(r),/^F\S* Dm\S* Bb\S* C\S* /);assert.ok(!/A#|D#/.test(r.abc));
});
test('bass, or both voices, with the same bars',()=>{
 const bass=Lead.write(heard,{what:'bass'},Transcribe);assert.match(bass.abc,/^K:F clef=bass$/m);assert.ok(notes(bass.abc).every(n=>n.pitch<60));
 const both=Lead.write(heard,{what:'both'},Transcribe),p=ABC.parseOnly(both.abc)[0];assert.equal(p.warnings,undefined);assert.match(both.abc,/^%%score \{ 1 \| 2 \}$/m);
 const voice=n=>both.abc.split('\n').filter(l=>l.startsWith('[V:'+n+']')).join(' ').replace(/\[V:\d\] /g,'').replace('|]','').split('|').filter(x=>x.trim());assert.equal(voice(1).length,voice(2).length);
 assert.ok(notes(both.abc,1).filter(n=>n.start%.5===0).length>=12,both.abc);
});
test('the player decides: key, meter and where the bar begins',()=>{
 assert.match(Lead.write(heard,{what:'lead',key:'Dm'},Transcribe).abc,/^K:Dm$/m);assert.match(Lead.write(heard,{what:'lead',meter:'3/4'},Transcribe).abc,/^M:3\/4$/m);
 const later=Lead.write(heard,{what:'lead',begins:[{time:lead+beat,at:1}]},Transcribe);assert.ok(later.marks.some(m=>Math.abs(m.time-lead-beat)<.06));assert.ok(!later.marks.some(m=>Math.abs(m.time-lead-4*beat)<.06));
 const some=Lead.write(heard,{what:'both',from:lead+8*beat-.02},Transcribe);assert.equal(some.marks.length,6);
 const o=Transcribe.parse('write: both\nmeter: 3/4');assert.equal(o.what,'both');assert.equal(Transcribe.format(o),'write: both\nmeter: 3/4');assert.equal(Transcribe.parse('write: <script>').what,undefined);
});
test('one voice alone gets no invented chords',()=>{
 const alone=Lead.hear(run(Hear.listen(weights,Hear.twice(sound(played.filter(n=>n[3]===1&&n[2]>70),21)))));
 const r=Lead.write(alone,{what:'lead'},Transcribe);assert.ok(r.alone);assert.deepEqual(r.chords,[]);assert.doesNotMatch(r.abc,/"/);
});
test('chord symbols stand where the chord changes and are read back',()=>{
 assert.equal(Transcribe.symbols('G4- G4',[{at:0,text:'G'},{at:4,text:'D7'}]),'"G"G4- "D7"G4');assert.equal(Transcribe.symbols('^G8',[{at:0,text:'E'},{at:4,text:'A'}]),'"E"^G4-"A"G4');assert.equal(Transcribe.symbols('z8',[{at:4,text:'A'}]),'z4 "A"z4');
 const tune=ABC.parseOnly('X:1\nM:4/4\nL:1/8\nK:G\n"G/B"B4 "Bb7"d4 | "Am"c8 |]\n')[0];assert.deepEqual(Transcribe.readSymbols(tune,[{start:0,length:1},{start:1,length:1}],8),[[{at:0,text:'G/B'},{at:4,text:'Bb7'}],[{at:0,text:'Am'}]]);
 const name=(root,type,bass,key)=>Lead.name({root,type,bass},Lead.names(key));assert.equal(name(9,'7',61,'Dm'),'A7/C#');assert.equal(name(5,'7',51,'Bb'),'F7/Eb');assert.equal(name(10,'',46,'C'),'Bb');assert.equal(name(3,'',null,'E'),'D#');assert.equal(name(0,'m',39,'Cm'),'Cm/Eb');
});
test('the package holds the model, its licence and nothing that calls out',()=>{
 for(const s of ['build-leadsheet','build-audiosuite','build-transcribeabc-ai'])execFileSync(process.execPath,['scripts/'+s+'.mjs','--check'],{cwd:at('.')});
 const plugin=JSON.parse(read('plugins/leadsheet/dist/plugin.json')),parts=JSON.parse(plugin.text).tiddlers;
 assert.match(parts['$:/plugins/huwiki/leadsheet/license'].text,/Copyright 2022 Spotify AB[\s\S]*Apache License/);assert.match(parts['$:/plugins/huwiki/leadsheet/readme'].text,/<%if [\s\S]*Basic Pitch[\s\S]*<%else%>[\s\S]*Basic Pitch/);
 for(const name of ['hear.js','lead.js','ear.js'])assert.doesNotMatch(parts['$:/plugins/huwiki/leadsheet/'+name].text,/fetch\(|XMLHttp|WebSocket|https?:\/\//);
 for(const e of ['transcribeabc','transcribeabc-ai'])assert.match(read('editions/'+e+'/manifest.json'),/plugins\/leadsheet\/dist/);
});
