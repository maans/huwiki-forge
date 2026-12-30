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
// A swung walking blues in E: two choruses, held back in bar 9 of the first.
const walking=[[40,44,47,44],[45,49,52,49],[40,44,47,50],[52,50,47,44],[45,47,49,51],[45,49,52,49],[40,44,47,49],[49,47,44,41],[42,44,45,46],[47,45,44,42],[40,44,47,44],[47,45,44,42]],shells=[[56,62],[55,61],[56,62],[56,62],[55,61],[55,61],[56,62],[53,59],[57,64],[57,63],[56,62],[57,63]];
const bluesNotes=[],bluesBeats=[];{let t=1;for(let c=0;c<2;c++)walking.forEach((bar,b)=>bar.forEach((p,q)=>{const d=c===0&&b===8&&q>1?1.2:.58;bluesBeats.push(t);bluesNotes.push([t,d*.9,p,1]);if(q%2===0)for(const s of shells[b])bluesNotes.push([t+d*.64,d*.3,s,.6]);if((b+q)%3===0)bluesNotes.push([t+d*.64,d*.33,[64,67,71,76][(b+c)%4],.9]);t+=d;}));}
const count=r=>r.form.places.join();
test('a blues is written from its form, with swing and a tempo that is held back',()=>{
 const r=Lead.write(Lead.hear(run(Hear.listen(weights,Hear.twice(sound(bluesNotes,60))))),{what:'both',form:'blues'},Transcribe);assert.match(r.abc,/^K:E$/m);assert.equal(ABC.parseOnly(r.abc)[0].warnings,undefined);
 const want=[...Array(12).keys()].join();assert.equal(count(r),want+','+want);const downs=bluesBeats.filter((t,i)=>i%4===0),near=downs.filter(t=>r.marks.some(m=>Math.abs(m.time-t)<.08)).length;assert.ok(near>=22,near+' of 24');
 const first=n=>r.chords.filter(c=>c.bar===n&&!c.at).map(c=>c.text)[0];assert.equal(first(9),'F#m7');assert.equal(first(10),'B7');assert.equal(first(11),'E7');assert.ok(r.swing>=58&&r.swing<=70,String(r.swing));
});
test('swing, triplets and semiquavers are written beat by beat',()=>{
 // Four bars at 100: swung quavers, a triplet in every second bar, semiquavers in the third.
 const d=.6,list=[],put=(b,parts,ps)=>parts.forEach((p,i)=>list.push({struck:true,pitch:ps[i%ps.length],from:1+(b+p)*d,to:1+(b+(parts[i+1]??1))*d-.02,level:.6,clear:1}));
 for(let bar=0;bar<8;bar++)for(let q=0;q<4;q++)put(bar*4+q,bar%2&&q===1?[0,1/3,2/3]:bar%3===2&&q===2?[0,.25,.5,.75]:q===3?[0]:[0,.65],[64+q,67+q,71+q]);
 const heard={notes:list,seconds:22},bars=[...Array(9).keys()].map(i=>1+i*4*d),write=o=>Transcribe.write(heard,{bars,meter:'4/4',key:'C',...o});
 const r=write({}),tune=ABC.parseOnly(r.abc)[0];assert.equal(tune.warnings,undefined);assert.ok(Math.abs(r.swing-65)<=2,String(r.swing));assert.equal(r.triplets,4);assert.equal((r.abc.match(/\(3/g)||[]).length,4);
 const starts=Align.notes(tune).map(n=>n.start);assert.equal(starts.length,list.length);assert.ok(starts.some(s=>Math.abs(s*12-Math.round(s*12))<1e-3&&Math.abs(s*16-Math.round(s*16))>.1));
 for(const b of r.abc.split('\n').slice(6).join(' ').replace('|]','').split('|').filter(x=>x.trim()))assert.equal(Transcribe.units(b),r.smallest,b);
 assert.equal(write({rhythm:'straight',triplets:false}).swing,0);assert.doesNotMatch(write({rhythm:'swing',triplets:false}).abc,/\(3/);assert.equal(write({rhythm:'swing',smallest:8}).smallest,8);
 const o=Transcribe.parse('rhythm: swing\ntriplets: no');assert.deepEqual([o.rhythm,o.triplets],['swing',false]);assert.equal(Transcribe.format(o),'rhythm: swing\ntriplets: no');
 assert.equal(Transcribe.symbols('(3ABc d2 e4',[{at:0,text:'G'},{at:4,text:'D'}]),'(3"G"ABc d2 "D"e4');
 // Lengths stay whole after triplets, wherever they stand.
 const dense=Transcribe.symbols('c2 (3C=CB, B, ^C2 F- (3ABc (3:2:2A2B d3 (3ABc e',[{at:0,text:'B7'},{at:8,text:'E7'},{at:12,text:'A7'}]);assert.doesNotMatch(dense,/\d\.\d/,dense);assert.equal(ABC.parseOnly('X:1\nL:1/8\nK:E\n'+dense+'|\n')[0].warnings,undefined);
 // The second quaver is played late, and a triplet stays even.
 const form=[{start:0,length:1,measure:1}],line=Align.swing([{start:0,end:4}],form,65,[{start:0},{start:.125},{start:.25},{start:.25+1/12},{start:.25+1/6}]);
 assert.ok(Math.abs(Align.time(line,form,.125)-.65)<1e-6);assert.ok(Math.abs(Align.time(line,form,.25+1/12)-4/3)<1e-6);assert.ok(Math.abs(Align.time(line,form,.625)-2.65)<1e-6);assert.ok(Math.abs(Align.time(line,form,.75)-3)<1e-6);
});
test('an instrument between two keys is moved onto them, and a wrong speed is seen',()=>{
 mine['$:/plugins/huwiki/audiosuite-abc/align.js']=Align;globalThis.$tw={wiki:{getTiddlerText:()=>read('plugins/leadsheet/src/basic-pitch-weights.txt')}};
 const Ear=one('$:/plugins/huwiki/leadsheet/ear.js','plugins/leadsheet/src/ear.js'),low=sound(played.slice(0,60).map(([t,d,p,l])=>[t,d,p-.467,l]),12),exact=sound(played.slice(0,60),12);
 assert.ok(Math.abs(Ear.tuning(exact).cents)<4);assert.equal(Ear.speed(Ear.tuning(exact)),0);assert.ok(Math.abs(Ear.tuning(low).cents+46.7)<4);assert.equal(Ear.speed(Ear.tuning(low)),48000/44100);
 const a=run(Ear.listen(exact,0)),b=run(Ear.listen(low,0)),clear=h=>h.all.filter(n=>n.over<.5&&n.on>.5),A=clear(a),B=clear(b),same=A.filter(x=>B.some(y=>y.pitch===x.pitch&&Math.abs(y.start-x.start)<.06)).length;assert.ok(same>=A.length*.8&&B.length<A.length*1.2,same+' '+A.length+' '+B.length);
 delete globalThis.$tw;
 const o=Transcribe.parse('write: lead\nform: blues');assert.equal(o.form,'blues');assert.equal(Transcribe.format(o),'write: lead\nform: blues');
});
test('the package holds the model, its licence and nothing that calls out',()=>{
 for(const s of ['build-leadsheet','build-audiosuite','build-transcribeabc-ai'])execFileSync(process.execPath,['scripts/'+s+'.mjs','--check'],{cwd:at('.')});
 const plugin=JSON.parse(read('plugins/leadsheet/dist/plugin.json')),parts=JSON.parse(plugin.text).tiddlers;
 assert.match(parts['$:/plugins/huwiki/leadsheet/license'].text,/Copyright 2022 Spotify AB[\s\S]*Apache License/);assert.match(parts['$:/plugins/huwiki/leadsheet/readme'].text,/<%if [\s\S]*Basic Pitch[\s\S]*<%else%>[\s\S]*Basic Pitch/);
 for(const name of ['hear.js','lead.js','ear.js'])assert.doesNotMatch(parts['$:/plugins/huwiki/leadsheet/'+name].text,/fetch\(|XMLHttp|WebSocket|https?:\/\//);
 for(const e of ['transcribeabc','transcribeabc-ai'])assert.match(read('editions/'+e+'/manifest.json'),/plugins\/leadsheet\/dist/);
});
