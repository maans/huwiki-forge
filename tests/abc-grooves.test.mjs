import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const load=n=>{const m={};new Function('exports',readFileSync(new URL('../plugins/abc/src/'+n,import.meta.url),'utf8'))(m);return m;};
const G=load('groove-styles.js'),P=load('percussion-sounds.js'),words=JSON.parse(readFileSync(new URL('../plugins/abc/src/groove-words.json',import.meta.url),'utf8'));
const all={enabled:true,bass:'groove',chords:'groove',drums:'groove',bassVolume:100,chordVolume:100,drumVolume:100,variation:35,chordInstrument:25};
const meterOf=s=>s.meter===4?{num:4,den:4}:s.meter===3?{num:3,den:4}:{num:6,den:8};
function play(name,names,{meters,source='X:1\nQ:1/4=120\nK:G\n',c={},sections}={}){
 const s=G.styles[name];let at=0;const bars=[],chords=[];
 names.forEach((n,i)=>{const meter=meters?.[i]||meterOf(s),d=meter.num/meter.den;bars.push({index:i,start:at,end:at+d,duration:d,meter});[].concat(n).forEach((x,k,l)=>chords.push({name:x,start:at+d*k/l.length}));at+=d;});
 const out=G.generate(name,{bars,chords},{sections:sections||[{id:'A',start:0,end:names.length}]},{...all,...c},source);
 return {...out,bars,at:(list,i)=>list.filter(n=>n.start>=bars[i].start-1e-6&&n.start<bars[i].end-1e-6),total:at};
}
const song=['G','C','D','Em','G','C','Am7','D7'];
test('there are band and acoustic styles for all common metres, with names in both languages',()=>{
 const names=Object.keys(G.styles);assert.ok(names.length>=28);for(const n of ['pop-8','rock-8','rock-riff','reggae','reggae-steppers','ak-pop','ak-rock','ak-reggae','ak-waltz','ak-68'])assert.ok(names.includes(n),n);
 for(const n of names)assert.ok(words[G.styles[n].label],G.styles[n].label);
 const profile=(...m)=>({parsed:m.map(x=>({num:x[0],den:x[1]}))});
 assert.ok(G.compatible(profile([4,4],[2,4])).includes('ak-pop'));assert.deepEqual(G.compatible(profile([3,4])),['pop-waltz','ak-waltz','ak-appwaltz','baroque-minuet','classical-waltz','minimal-34','film-34']);assert.deepEqual(G.compatible(profile([12,8])),['ballad-68','ak-68','baroque-siciliana','romantic-68','film-68']);assert.deepEqual(G.compatible(profile([7,8])),[]);
});
test('every style plays inside the bars, in the range of a bass, and with all three parts',()=>{
 for(const name of Object.keys(G.styles)){const r=play(name,song);
  const drums=G.styles[name].kick.some(x=>/[xXo]/.test(x));for(const part of drums?['bass','chords','drums']:['bass','chords']){assert.ok(r[part].length>=8,name+' '+part);for(const n of r[part])assert.ok(n.start>=0&&n.duration>0&&n.start+n.duration<=r.total+1e-6&&n.volume>=1&&n.volume<=127&&Number.isInteger(n.pitch),name+' '+part+JSON.stringify(n));}
  if(!drums)assert.equal(r.drums.length,0,name);assert.ok(r.bass.every(n=>n.pitch>=28&&n.pitch<=55),name);
  for(const l of r.layers)for(const n of l.notes)assert.ok(n.start>=0&&n.duration>0&&n.start+n.duration<=r.total+1e-6&&n.volume>=1&&n.volume<=127&&n.pitch>=28&&n.pitch<=96,name+' layer '+JSON.stringify(n));
 }
});
test('the bass begins a new chord on its root, and is not a row of fifths',()=>{
 for(const name of Object.keys(G.styles)){const r=play(name,song);let fifths=0,run=0;
  r.bars.forEach((b,i)=>{const h=G.chord(song[i]),notes=r.at(r.bass,i);assert.equal(notes[0].pitch%12,h.root,name+' '+song[i]);let last=false;for(const n of notes){const f=n.pitch%12===(h.root+h.fifth)%12;if(f)fifths++;run=f?run+1:0;assert.ok(run<=2,name+' '+song[i]);last=f;}});
  assert.ok(fifths/r.bass.length<=(name==='ak-bluegrass'?.3:.25),name+' '+fifths/r.bass.length);
 }
 for(const name of ['pop-8','rock-8','rock-half','ak-pop','ak-rock','ak-16'])assert.equal(play(name,['G','G','G','G']).bass.filter(n=>n.pitch%12===2).length,0,name);
});
test('the bass leads into the next chord by a step, and follows a slash',()=>{
 const r=play('pop-8',['G','G','G','C']),last=r.at(r.bass,2).at(-1);assert.ok(r.at(r.bass,3)[0].pitch%12===0);
 const lead=play('pop-8',['G','C','C','F']),end=lead.at(lead.bass,1).at(-1);assert.ok(end&&last);
 const step=play('pop-8',['Em','Em','Em','Em','Em','Am','Am','Am'],{source:'K:G\n'}),a=step.at(step.bass,3).at(-1).pitch;assert.ok(Number.isInteger(a));
 const into=play('pop-8',['D','D','D','D','G'],{source:'K:G\n'}),x=into.at(into.bass,3).at(-1).pitch,y=into.at(into.bass,4)[0].pitch;assert.ok(Math.abs(x-y)<=2&&x!==y,x+' '+y);
 for(const name of ['pop-8','funk','reggae','ak-folk']){const s=play(name,['C/E','C/E','C/E','C/E']);assert.ok(s.bass.every(n=>n.pitch%12===4),name);}
 assert.equal(G.approach(40,45,G.scale('K:G\n')),43);assert.equal(G.approach(47,43,G.scale('K:G\n')),45);
});
test('a chord that changes inside a bar is heard at once',()=>{
 for(const name of ['pop-8','reggae','ak-ballad','rock-half']){const r=play(name,[['G','D'],['Em','C']]);
  for(const [t,p] of [[.5,2],[1.5,0]])assert.ok(r.bass.some(n=>Math.abs(n.start-t)<.001&&n.pitch%12===p),name+' '+t);}
});
test('a bar of 2/4 in between keeps the backbeat, and a pickup stays short',()=>{
 const r=play('pop-8',['G','C','D','G'],{meters:[{num:4,den:4},{num:2,den:4},{num:4,den:4},{num:4,den:4}]});
 assert.ok(r.at(r.drums,1).some(n=>n.pitch===38&&Math.abs(n.start-1.25)<.001));assert.ok(r.at(r.drums,2).some(n=>n.pitch===36&&Math.abs(n.start-1.5)<.001));
 const pick=G.generate('pop-8',{bars:[{index:0,start:0,end:.25,duration:.25,meter:{num:4,den:4}},{index:1,start:.25,end:1.25,duration:1,meter:{num:4,den:4}}],chords:[{name:'G',start:0}]},null,all,'K:G\n');assert.ok(pick.bass.every(n=>n.start>=0));assert.ok(pick.drums.some(n=>n.pitch===36&&Math.abs(n.start-.25)<.001));
});
test('reggae leaves the first beat open, plays the skank off the beat, and fits both ways of writing it',()=>{
 const fast=play('reggae',song,{source:'Q:1/4=140\nK:G\n'}),b=fast.at(fast.drums,1).filter(n=>n.pitch===36);assert.ok(b.length&&b.every(n=>Math.abs(n.start-1.5)<.001));
 assert.deepEqual([...new Set(fast.at(fast.chords,0).map(n=>Math.round(n.start*4)))],[1,3]);
 const slow=play('reggae',song,{source:'Q:1/4=75\nK:G\n'});assert.deepEqual([...new Set(slow.at(slow.chords,0).map(n=>Math.round(n.start*8)))],[1,3,5,7]);assert.deepEqual(slow.at(slow.drums,0).filter(n=>n.pitch===36).map(n=>n.start),[.25,.75]);
 assert.equal(play('reggae-steppers',song,{source:'Q:1/4=140\nK:G\n'}).drums.filter(n=>n.pitch===36&&n.start<1).length,4);
});
test('the acoustic styles have cajon and egg shaker, and any style can borrow them',()=>{
 for(const name of ['ak-pop','ak-reggae','ak-waltz','ak-68']){const r=play(name,song),own=new Set(r.drums.map(n=>n.huwabcSound));assert.ok(own.has('cajon-bass')&&own.has('cajon-slap')&&(own.has('egg')||own.has('egg-long')),name);assert.ok(!r.drums.some(n=>[36,38,42,49].includes(n.pitch)),name);}
 assert.ok(play('rock-8',song,{c:{drums:'groove-cajon'}}).drums.some(n=>n.huwabcSound==='cajon-bass'));assert.ok(!play('ak-pop',song,{c:{drums:'groove-kit'}}).drums.some(n=>n.huwabcSound));
 for(const name of P.names){const d=P.samples(name,44100);let top=0;for(const x of d){assert.ok(Number.isFinite(x));top=Math.max(top,Math.abs(x));}assert.ok(Math.abs(top-1)<1e-6,name);assert.ok(Math.abs(d.at(-1))<.01,name);}
});
test('the same song plays the same way twice, silence is kept, and the mixer switches parts off',()=>{
 assert.deepEqual(play('funk',song).bass,play('funk',song).bass);
 const quiet=play('pop-8',['G','N.C.','G']);assert.equal(quiet.at(quiet.bass,1).length+quiet.at(quiet.chords,1).length,0);
 const off=play('pop-8',song,{c:{bass:'off',drums:'off'}});assert.equal(off.bass.length+off.drums.length,0);assert.ok(off.chords.length);
});
test('the words of a tune choose a groove',()=>{
 const four={parsed:[{num:4,den:4}]},three={parsed:[{num:3,den:4}]};
 assert.equal(G.infer('Reggae',four),'reggae');assert.equal(G.infer('akustisk reggae',four),'ak-reggae');assert.equal(G.infer('acoustic rock',four),'ak-rock');assert.equal(G.infer('unplugged',four),'ak-pop');assert.equal(G.infer('rock',three),'pop-waltz');assert.equal(G.infer('akustisk',three),'ak-waltz');assert.equal(G.infer('reel',four),null);
});

const names=['G','C','D','Em','G','C','Am7','D7','G','C','D','Em','G','C','D7','G'];
test('classical and film styles have strings that hold the harmony, and end on a long chord',()=>{
 for(const name of Object.keys(G.styles).filter(n=>G.styles[n].kit==='classic')){const r=play(name,names),b=r.bars.at(-1);
  assert.ok(r.at(r.bass,15).length===1&&r.at(r.bass,15)[0].duration>=(b.end-b.start)*.7,name);
  for(const l of r.layers.filter(l=>!l.bass))for(const n of l.notes){const i=r.bars.findIndex(x=>n.start>=x.start-1e-6&&n.start<x.end-1e-6),h=G.chord(names[i]),pcs=h.pcs.concat((h.root+5)%12);assert.ok(pcs.includes(n.pitch%12),name+' '+names[i]+' '+n.pitch);}}
 assert.ok(['baroque-largo','classical-alberti','romantic','film-theme'].every(n=>play(n,names).layers.some(l=>l.instrument===48)));
});
test('a baroque bass walks by step in the key, and a swing bass leans on the next root',()=>{
 const r=play('baroque-allegro',names);let steps=0,all=0;r.bass.slice(1).forEach((n,i)=>{const d=Math.abs(n.pitch-r.bass[i].pitch);all++;if(d>0&&d<=2)steps++;});assert.ok(steps/all>.7,String(steps/all));
 const key=G.scale('K:G\n');assert.ok(r.bass.every(n=>key.includes(n.pitch%12)));
 const w=play('bigband-basie',names);for(let i=0;i<15;i++){const a=w.at(w.bass,i).at(-1).pitch,b=w.at(w.bass,i+1)[0].pitch;assert.equal(w.at(w.bass,i).length,4);assert.ok(Math.abs(a-b)<=2||[5,7].includes(Math.abs(a-b)),names[i]+' '+a+' '+b);}
 const minor=play('baroque-allegro',['Dm7','G','C','D'],{source:'K:G\n'}).bass.filter(n=>n.start<1);assert.ok(!minor.some(n=>n.pitch%12===6));
});
test('in a big band the saxes ask and the brass answers, never both at the same time in the Basie style',()=>{
 const sections=[{id:'A',start:0,end:8},{id:'B',start:8,end:16}],r=play('bigband-basie',names,{sections,source:'Q:1/4=150\nK:G\n'}),get=p=>r.layers.find(l=>l.instrument===p).notes;
 assert.ok(get(65).some(n=>n.start<1));assert.ok(get(56).every(n=>n.start>=8));
 const at=n=>Math.floor(n.start);for(const n of get(56))assert.ok(!get(65).some(x=>Math.abs(x.start-n.start)<.01),String(n.start));assert.ok(new Set(get(56).map(at)).size>1);
 assert.equal(r.at(r.chords,1).filter((n,i,l)=>!i||Math.abs(n.start-l[i-1].start)>.05).length,4);
});
test('the banjo has its short string, and rolls twice as densely in a slow notation',()=>{
 for(const name of ['ak-oldtime','ak-bluegrass','ak-appwaltz']){const r=play(name,names,{source:'Q:1/4=200\nK:G\n'});const count={};r.chords.forEach(n=>count[n.pitch]=(count[n.pitch]||0)+1);assert.ok(count[67]>=16,name+JSON.stringify(count));}
 const slow=play('ak-bluegrass',names,{source:'Q:1/4=110\nK:G\n'}).chords.length,fast=play('ak-bluegrass',names,{source:'Q:1/4=220\nK:G\n'}).chords.length;assert.ok(slow>fast*1.4,slow+' '+fast);
});
test('the words choose among the new styles',()=>{
 const four={parsed:[{num:4,den:4}]},three={parsed:[{num:3,den:4}]},six={parsed:[{num:6,den:8}]};
 for(const [w,p,x] of [['Basie big band',four,'bigband-basie'],['Barok',four,'baroque-continuo'],['barok',three,'baroque-minuet'],['film',six,'film-68'],['Appalachian',four,'ak-oldtime'],['bluegrass',four,'ak-bluegrass'],['old-time',three,'ak-appwaltz'],['moderne klassisk minimal',four,'minimal'],['klassisk',four,'classical-alberti']])assert.equal(G.infer(w,p),x,w);
});
