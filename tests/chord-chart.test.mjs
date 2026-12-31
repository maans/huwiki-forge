import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const path=new URL('../plugins/audiosuite-abc/src/',import.meta.url),cache={};
function load(title){const name=title.split('/').pop();if(cache[name])return cache[name].exports;const m=cache[name]={exports:{}};new Function('exports','require','module',readFileSync(new URL(name,path),'utf8'))(m.exports,load,m);return m.exports;}
const Chords=load('chords.js'),Transcribe=load('transcribe.js'),RATE=load('align.js').RATE;
let seed=7;const noise=()=>{seed=(seed*16807)%2147483647;return seed/2147483647*2-1;};
// A synthetic band: bass, chords with overtones, a loud drum on every beat, hiss
// and a "singer" who slides between the notes.
function band(chart,{beat=.6,per=4,mess=.25}={}){
 const n=Math.ceil(chart.length*per*beat*RATE)+RATE,out=new Float32Array(n);
 const tone=(pitch,from,len,level)=>{for(let h=1;h<6;h++){const w=2*Math.PI*440*2**((pitch-69)/12)*h/RATE,a=Math.round(from*RATE);for(let i=0;i<len*RATE&&a+i<n;i++)out[a+i]+=level/h*Math.sin(w*i)*Math.exp(-i/RATE*1.5)*Math.min(1,i/60);}};
 chart.forEach((bar,b)=>bar.forEach(([root,minor],q)=>{const from=(b*per+q*per/bar.length)*beat,beats=per/bar.length;for(let x=0;x<beats;x++){if(x%2===0)tone(36+(root+0)%12,from+x*beat,2*beat,.3);for(const s of [0,minor?3:4,7])tone(48+(root+s)%12,from+x*beat,beat,.12);}}));
 for(let b=0;b<chart.length*per;b++){const a=Math.round(b*beat*RATE);for(let i=0;i<900;i++)out[a+i]+=noise()*.5*Math.exp(-i/250);}
 let phase=0;for(let i=0;i<n;i++){phase+=2*Math.PI*(330+120*Math.sin(i/RATE*2.1))/RATE;out[i]+=.12*Math.sin(phase)+noise()*mess*.3;}
 return out;
}
function hear(samples,from){const work=Chords.hear(samples,from);let s;while(!(s=work.next()).done);return s.value;}
const G=[7],C=[0],D=[2],Em=[4,true],verse=[[G],[G],[C],[G],[D,Em],[G,C],[D],[G]],Am=[9,true],bridge=[[Am],[Em],[Am],[D],[Am],[Em],[C],[D]];
const song=[...verse,...verse,...bridge,...verse],heard=hear(band(song));
test('a noisy band gives a chord chart with bars, key, bass and form',()=>{
 const r=Chords.write(heard,{title:'Rod'},Transcribe);
 assert.match(r.abc,/^X:1\nT:Rod\nM:4\/4\nL:1\/8\nQ:1\/4=(99|100|101)\nK:G clef=none stafflines=0\n/);
 assert.ok(Math.abs(r.bars.length-song.length)<=1,String(r.bars.length));
 const plain=r.abc.replace(/^P:.*$/gm,'').replace(/x\d+/g,'').replace(/[|\s]+/g,' ');
 assert.match(plain,/"G" "C" "G" "D" "Em" "G" "C" "D" "G"/);assert.match(plain,/"Am" "Em" "Am" "D"/);
 assert.ok((r.abc.match(/^P:A$/gm)||[]).length>=2,r.abc);
 assert.equal(r.marks.length,r.bars.length);assert.ok(r.marks.every((m,i)=>!i||m.time>r.marks[i-1].time));assert.equal(r.rough,true);
});
test('every bar is full, with and without bass notes',()=>{for(const bass of [undefined,'notes']){
 const r=Chords.write(heard,{bass},Transcribe),bars=r.abc.replace(/x(?=\d)/g,'z').split('\n').slice(6).filter(l=>!/^P:/.test(l)).join(' ').replace(/\[[A-Z]:[^\]]*\]/g,'').split('|').map(b=>b.trim()).filter(b=>b&&b!==']');
 bars.slice(1,-1).forEach((b,i)=>assert.equal(Transcribe.units(b),Number(r.bars[i+1].meter[0])*2,b));
}});
test('meter, key, marked bars and a passage are followed',()=>{
 const waltz=hear(band([[C],[C],[[5]],[G],[C],[Am],[G],[C],[C],[C],[[5]],[G],[C],[Am],[G],[C]],{per:3}));
 assert.match(Chords.write(waltz,{},Transcribe).abc,/M:3\/4/);
 const marked=Chords.write(heard,{bars:[2.4,4.8,7.2,9.6]},Transcribe);assert.ok([2.4,4.8,7.2].every(t=>marked.marks.some(m=>Math.abs(m.time-t)<.02)));assert.equal(marked.sure,1);
 assert.match(Chords.write(heard,{key:'D'},Transcribe).abc,/K:D clef=none/);
 const part=Chords.write(heard,{from:9.6,to:28.8},Transcribe);assert.ok(part.marks[0].time>9&&part.marks.at(-1).time<29);
 assert.ok(Chords.write(hear(band(verse),30),{},Transcribe).marks[0].time>=29.9);
 for(const meter of ['3/4','6/8','7/8','2/4','5/4'])assert.match(Chords.write(heard,{meter},Transcribe).abc,new RegExp('M:'+meter));
 assert.match(Chords.write(heard,{changes:[{bar:5,meter:'3/4'},{bar:9,key:'C'}]},Transcribe).abc,/\[M:3\/4\][\s\S]*\[K:C clef=none/);
});
test('mere noise is not refused, only silence is',()=>{
 const hiss=new Float32Array(RATE*12).map(()=>noise()*.3),r=Chords.write(hear(hiss),{},Transcribe);assert.match(r.abc,/^X:1/);assert.ok(r.bars.length);
 assert.match(Chords.write(hear(hiss.slice(0,RATE)),{},Transcribe).abc,/^X:1/);
 assert.throws(()=>hear(new Float32Array(RATE*3)),/silent/);
});
test('the bass is told after a slash, or written 8va bassa',()=>{
 const inverted=[[C],[C],[G],[C],[C],[C],[G],[C]],sound=hear(band(inverted,{mess:.05}));assert.doesNotMatch(Chords.write(sound,{},Transcribe).abc,/"[^"]*\/[^"]*"/);
 const notes=Chords.write(heard,{bass:'notes'},Transcribe).abc;assert.match(notes,/K:G clef=bass-8 octave=1\n/);assert.match(notes,/"G"G,,,8/);assert.doesNotMatch(notes,/x\d/);
 const key={root:0,minor:false},C1={root:0,type:'',bass:0};assert.equal(Chords.name(C1,key,4),'C/E');assert.equal(Chords.name(C1,key),'C');assert.equal(Chords.name({root:5,type:'/2',bass:7},{root:7,minor:false}),'F/G');assert.equal(Chords.name({root:9,type:'m7',bass:9},key,0),'Am7/C');
});
test('8va bassa keeps the notes and moves the staff',()=>{
 assert.match(Transcribe.lower('X:1\nK:G\nGABc|\n'),/K:G clef=treble-8 octave=1\nGABc/);assert.match(Transcribe.lower('X:1\nK:Em clef=bass\nE,|\n'),/K:Em clef=bass-8 octave=1\nE,/);
 const both=Transcribe.lower('X:1\nV:1 clef=treble\nV:2 clef=bass\nK:G\n');assert.match(both,/V:1 clef=treble\nV:2 clef=bass-8 octave=1\nK:G\n/);
});
test('the choices are kept as text',()=>{const o=Transcribe.parse(Transcribe.format({what:'chords',bass:'notes',octave:'8va',changes:[]}));assert.deepEqual([o.what,o.bass,o.octave],['chords','notes','8va']);});
test('Stop is not rewritten on every frame, and AudioSuite ABC manages without AudioSuite',()=>{
 const record=readFileSync(new URL('record.js',path),'utf8'),widget=readFileSync(new URL('widget.js',path),'utf8');
 assert.match(record,/if\(play\.textContent!==text\)play\.textContent=text/);assert.doesNotMatch(widget,/require\("\$:\/plugins\/NoteStreams/);
});

test('a written bass sounds like a bass and takes over the bass of the accompaniment',()=>{
 const chart=Chords.write(heard,{},Transcribe).abc,notes=Chords.write(heard,{bass:'notes'},Transcribe).abc,both='X:1\n%%score { 1 | 2 }\nV:1 clef=treble\nV:2 clef=bass\nK:G\n[V:1] G8 |]\n[V:2] G,,8 |]\n';
 assert.equal(Transcribe.bassSound(chart),chart);assert.match(Transcribe.bassSound(notes),/%%MIDI program 33\nK:G clef=bass-8/);
 const two=Transcribe.bassSound(both);assert.match(two,/\[V:1\] G8 \|\]\nV:2\n%%MIDI program 33\n\[V:2\]/);assert.equal(Transcribe.bassSound(two),two);
 assert.match(Transcribe.bassSound(Transcribe.lower(both)),/%%MIDI program 33/);
 const back=(...a)=>{const t=Transcribe.backing(...a);return t&&JSON.parse(t);};
 assert.deepEqual(back('',chart,true),{style:'auto',enabled:true});assert.deepEqual(back('',notes,false),{style:'auto',enabled:true,bassSource:'voice:0'});
 assert.deepEqual(back('',both,false),{style:'auto',enabled:false,bassSource:'voice:1'});assert.equal(back('','X:1\nK:G\nG8|',false),undefined);
 // The player's own mix is kept, and a bass that is gone gives its place back.
 const own=JSON.stringify({style:'swing',enabled:false,drumVolume:12,bassSource:'voice:0'});
 assert.deepEqual(back(own,chart,true),{style:'swing',enabled:false,drumVolume:12,bassSource:'style'});assert.equal(back(own,both,false).bassSource,'voice:1');
});
test('the chords of a chart can be heard, with the bass after the slash',()=>{
 const n=t=>Transcribe.chordNotes(t),pcs=t=>n(t).slice(1).map(p=>p%12).sort((a,b)=>a-b);
 assert.equal(n('C/E')[0],28);assert.equal(n('G')[0],31);assert.equal(n('F#m')[0],30);assert.deepEqual(pcs('C/E'),[0,4,7]);assert.deepEqual(pcs('Am7'),[0,4,7,9]);assert.deepEqual(pcs('Bb'),[2,5,10]);assert.deepEqual(pcs('Dsus4'),[2,7,9]);assert.deepEqual(pcs('Cmaj7'),[0,4,7,11]);assert.deepEqual(n('N.C.'),[]);
});
