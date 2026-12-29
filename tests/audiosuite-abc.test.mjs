import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const root=new URL('../',import.meta.url),json=async p=>JSON.parse(await readFile(new URL(p,root),'utf8')),inside=p=>JSON.parse(p.text).tiddlers;
const load=await abcModules(),Align=load('$:/plugins/huwiki/audiosuite-abc/align.js'),ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Plan=load('$:/plugins/huwiki/abc/repeat-plan.js');
const Recording=load('$:/plugins/huwiki/abc/mini-recording.js');
const tunes=await json('plugins/audiosuite-examples/src/tunes.json'),truth=await json('plugins/audiosuite-examples/src/truth.json');
const score=abc=>({form:Align.form(Plan.build(ABC,abc,null)),notes:Align.notes(ABC.parseOnly(abc)[0])});
const run=work=>{let step;while(!(step=work.next()).done);return step.value;};
// A plain tone per note, independent of the recordings in the package.
function sing(notes,time,seconds,shift=0){
 const out=new Float32Array(Math.ceil(seconds*Align.RATE));
 for(const n of notes){
  const from=time(n.start),to=time(n.start+n.duration),hz=440*2**((n.pitch+shift-69)/12);
  for(let i=Math.round(from*Align.RATE);i<Math.min(out.length,to*Align.RATE);i++){const t=i/Align.RATE-from;out[i]+=.2*Math.exp(-3*t)*(Math.sin(2*Math.PI*hz*t)+.4*Math.sin(4*Math.PI*hz*t)+.2*Math.sin(6*Math.PI*hz*t));}
 }
 return out;
}
const uneven=at=>.7+at*2.3+.25*Math.sin(at*1.3);
test('the packages are built from their sources',()=>{execFileSync(process.execPath,['scripts/build-audiosuite.mjs','--check'],{cwd:root});});
test('repeats, endings and upbeats become performed bars',()=>{
 const {form}=score(tunes[1].abc);
 assert.deepEqual(form.map(b=>b.measure),[1,2,3,4,1,2,3,5,6,7,8,9]);
 const upbeat=score('X:1\nT:t\nM:3/4\nL:1/4\nK:C\nG|c2d|e3|]\n').form;
 assert.deepEqual(upbeat.map(b=>[b.start,b.length]),[[0,.25],[.25,.75],[1,.75]]);
});
test('bars are exact at marks, estimated between and never outside the recording',()=>{
 const form=score('X:1\nT:t\nM:4/4\nL:1/4\nK:C\nCDEF|CDEF|CDEF|CDEF|]\n').form;
 const bars=Align.bars([{time:1,measure:1,visit:0},{time:5,measure:3,visit:2}],form,2,8);
 assert.deepEqual(bars.map(b=>b.start),[1,3,5,7]);assert.deepEqual(bars.map(b=>b.exact),[true,false,true,false]);
 assert.equal(bars[3].end,8);assert.equal(Align.at(bars,3),1);assert.equal(Align.at(bars,.5),-1);
 assert.equal(Align.bars([],form,2,0)[1].start,2);
});
test('unordered, foreign and offbeat marks cannot move a bar backwards',()=>{
 const form=score(tunes[1].abc).form;
 const found=Align.downbeats([{time:1,measure:1},{time:2,measure:2,beat:2},{time:3,measure:1},{time:2.5,measure:9,visit:3}],form);
 assert.deepEqual(found,[{visit:0,time:1},{visit:4,time:3}]);
 assert.equal(Align.choose(Align.bars([],form,2,0),2,1),5);assert.equal(Align.choose(Align.bars([],form,2,0),2,5),1);
});
test('every tune is followed through an uneven tempo, also transposed',()=>{
 for(const tune of tunes)for(const shift of [0,3]){
  const {form,notes}=score(tune.abc),end=form.at(-1).start+form.at(-1).length;
  const result=run(Align.follow(sing(notes,uneven,uneven(end)+.6,shift),notes,form));
  assert.equal(result.shift,shift);assert.ok(result.quality<.5);assert.equal(result.marks.length,form.length);
  const wrong=result.marks.filter((m,i)=>Math.abs(m.time-uneven(form[i].start))>.06);
  assert.deepEqual(wrong,[],tune.id+' '+shift);
 }
});
test('another tune is recognisably a poor match, and silence is refused',()=>{
 const a=score(tunes[0].abc),b=score(tunes[2].abc);
 assert.ok(run(Align.follow(sing(b.notes,uneven,20),a.notes,a.form)).quality>.65);
 assert.throws(()=>run(Align.follow(new Float32Array(50000),a.notes,a.form)),/silent/);
});
test('the timing format is the one ABC Musik reads',()=>{
 const marks=truth.oevevals,order=marks.map(m=>m.measure);
 assert.deepEqual(Recording.cues(JSON.stringify(marks)),marks);
 assert.equal(Recording.timeAtMeasure(marks,2,marks[5].time,order),marks[5].time);
});
test('the edition is assembled from plugins, with its own examples and no network',async()=>{
 const manifest=await json('editions/audiosuite/manifest.json'),catalog=await json('catalog/editions.json'),names=await json('catalog/assembler-i18n.json'),registry=await json('library/plugins/registry.json');
 assert.ok(catalog.editions.some(e=>e.id==='audiosuite'));assert.ok(names.editions.audiosuite.da&&names.editions.audiosuite.en);
 for(const name of ['audiosuite','audiosuite-forge','audiosuite-abc','audiosuite-examples']){
  const plugin=await json('plugins/'+name+'/dist/plugin.json');
  assert.ok(manifest.plugins.includes('../../plugins/'+name+'/dist/plugin.json'));
  assert.ok(names.packages[plugin.title].da&&names.packages[plugin.title].en);
  assert.equal(registry.items.find(x=>x.fields.title===plugin.title).fields.version,plugin.version);
 }
 // Only the YouTube module may name another site, and only YouTube's player.
 for(const [title,t] of Object.entries(inside(await json('plugins/audiosuite-abc/dist/plugin.json')))){
  if(title.endsWith('/readme'))continue;assert.doesNotMatch(t.text,/XMLHttpRequest/);
  // The one file that may be read is the wiki's own recording, from its own site.
  assert.equal((t.text.match(/fetch\(/g)||[]).length,title.endsWith('/widget.js')?1:0,title);
  if(title.endsWith('/widget.js'))assert.match(t.text,/url\.origin!==location\.origin\)throw Error\("choose"\);bytes=await\(await fetch\(url\.href\)\)/);
  const sites=t.text.match(/https?:\/\/[\w.-]+/g)||[];assert.ok(sites.every(s=>title.endsWith('/youtube.js')&&/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(s)),title+' '+sites);
 }
 const start=await json('editions/audiosuite/tiddlers/start.json'),titles=new Set([...start.map(t=>t.title),...Object.keys(inside(await json('plugins/audiosuite-examples/dist/plugin.json')))]);
 for(const t of start)for(const m of String(t.text).matchAll(/^<\$forge-audio-score tune="([^"]+)" src="([^"]+)"\/>\n$/gm)){assert.ok(titles.has(m[1]),m[1]);assert.ok(titles.has(m[2]),m[2]);}
});
