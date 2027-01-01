import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const pkg=JSON.parse(await readFile(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8'));
const entries=JSON.parse(pkg.text).tiddlers,prefix='$:/plugins/huwiki/abc/',cache={};
function load(name){if(cache[name])return cache[name];const exports={};cache[name]=exports;if(name==='i18n.js')return cache[name]={language:()=>'da'};const module={exports};
 runInNewContext(entries[prefix+name].text,{exports,module,window:{},setTimeout,clearTimeout,require:id=>load(id.slice(prefix.length))});return cache[name]=module.exports;}
const ABC=load('vendor/abcjs.js'),Sing=load('sing-along.js'),Plans=load('repeat-plan.js'),Backing=load('accompaniment.js');
const head=(k='C',m='4/4')=>'X:1\nM:'+m+'\nL:1/4\nQ:1/4=120\nK:'+k+'\n';
const read=(source,fields={})=>Sing.analyse(ABC,source,Plans.build(ABC,source,{}),fields);
const eight='"C"c2 e2|"F"A2 f2|"G"B2 d2|"C"c4|"Am"c2 e2|"F"A2 f2|"C"G2 c2|';
const lengths=song=>song.rounds.map(r=>r.endBar-r.startBar).join();
function sound(source,options={bars:4},mix={}){
 const tune=ABC.parseOnly(source)[0],config={enabled:true,style:'custom',bass:'alternate',chords:'offbeat',drums:'pop',...mix},prepared=Backing.prepare(ABC,tune,source,config,true,{'abc-ending-mode':'written'});
 const song=Sing.analyse(ABC,source,prepared.repeatPlan,{}),before=tune.setUpAudio({});return {song,before,after:Sing.extend(before,song,options)};
}
test('verses are found in a counted repeat, in written-out verses and by their names',()=>{
 assert.equal(lengths(read(head()+'|:"^6x"'+eight+'"G"B4:|\n')),'8,8,8,8,8,8');
 assert.equal(lengths(read(head()+'|'+(eight+'"G"B4|').repeat(3)+'\n')),'8,8,8');
 const a='C D E F|'.repeat(4),b='c B A G|'.repeat(5),c='E E E E|G G G G|'.repeat(3);
 assert.equal(lengths(read(head()+'P:Vers 1\n'+a+'\nP:Omkvæd\n'+b+'\nP:Vers 2\n'+a+'\nP:Bro\n'+c+'\nP:Outro\nC4|]\n')),'9,10');
 assert.equal(lengths(read(head()+a+b+c+'\n')),'15','A song without verses is one round');
});
test('the introduction is the last bars, with room for the sung pickup',()=>{
 const source=head()+'G|'+eight+'"G"B3 G|'+eight+'"C"c3|]\n',{song,before,after}=sound(source);
 assert.equal(song.pickup,.25);assert.equal(after.lead,3.75);assert.equal(after.bars,4);
 const melody=after.sequence.tracks[0].filter(e=>e.cmd==='note'),intro=melody.filter(e=>e.start<after.lead);
 assert.deepEqual([...intro.map(e=>e.start)],[0,.5,1,1.5,2,2.5,3],'The pickup of the next verse is left to the singers');
 assert.ok(intro.every(e=>e.start+e.duration<=after.lead+1e-6&&e.startChar===undefined));
 const sung=melody.filter(e=>e.start>=after.lead);
 assert.equal(JSON.stringify(sung.map(e=>[+(e.start-after.lead).toFixed(5),e.pitch])),JSON.stringify(before.tracks[0].filter(e=>e.cmd==='note').map(e=>[+e.start.toFixed(5),e.pitch])),'The song itself is unchanged');
 assert.equal(sound(source,{bars:2}).after.lead,1.75);assert.equal(sound(source,{bars:0}).after.lead,0);
});
test('a written introduction is not doubled',()=>{
 const own=read(head()+'P:Intro\nz4|z4|\nP:Vers 1\n'+eight+'B4|\n');assert.equal(own.hasIntro,true);assert.equal(Sing.introWindow(own,4),null);
 assert.equal(read(head()+'z4|z4|'+eight+'B4|\n').hasIntro,true);
});
test('only an open last chord is taken home, and it can be turned off',()=>{
 const open=(key,chord)=>read(head(key)+eight+'"'+chord+'"B4|]\n').open;
 for(const [key,chord] of [['C','G'],['C','F/C'],['D','A7'],['Em','B7'],['Dm','C'],['G','C/D']])assert.equal(open(key,chord),true,key+' '+chord);
 for(const [key,chord] of [['C','C'],['Am','C'],['Em','G'],['D','Bm'],['Eb','F'],['C','N.C.']])assert.equal(open(key,chord),false,key+' '+chord);
 const source=head('D')+eight+'"A"A4|]\n',on=sound(source).after,off=sound(source,{bars:4,tonic:false}).after;
 assert.equal(on.follows,true);assert.equal(on.tailAt,8);assert.equal(off.follows,false);
 const last=on.sequence.tracks.filter(t=>t.huwabcPart==='chordVolume')[0].filter(e=>e.cmd==='note'&&e.start>=on.lead+8-1e-6);
 assert.equal(last.map(e=>e.pitch%12).sort((a,b)=>a-b).join(),'2,6,9','D major');
});
test('choices are saved only when they differ, and change the prepared sound',()=>{
 const usual=Backing.clean({});assert.equal('introBars' in usual||'tonicEnding' in usual,false);
 assert.equal(Backing.clean({introBars:8}).introBars,8);assert.equal('introBars' in Backing.clean({introBars:3}),false);assert.equal(Backing.clean({introBars:0}).introBars,0);
 assert.equal(Backing.liveConfigChange({},{introBars:2}),false);assert.equal(Backing.liveConfigChange({tonicEnding:false},{}),false);
});
test('a bar without a chord symbol is no mistake, and remarks are not repeated for every verse',()=>{
 const Timeline=load('performance-timeline.js'),source=head('D')+'|:"^6x"A|d2 d2|"A"e4|"D"d3:|\n',tune=ABC.parseOnly(source)[0],prepared=Backing.prepare(ABC,tune,source,{enabled:true,style:'custom',bass:'alternate',chords:'offbeat',drums:'off'},true,{});
 // Without an engraving the clock is built here from the same performed order.
 const voice=Plans.collect(tune).voices[0];let at=0;const events=[];
 prepared.repeatPlan.order.forEach(i=>{let inside=0;voice.measures[i].events.filter(e=>e.el_type==='note').forEach(e=>{events.push({type:'event',milliseconds:(at+inside)*2000,startChar:e.startChar,startCharArray:[e.startChar]});inside+=e.duration;});at+=voice.measures[i].duration;});
 tune.noteTimings=[...events,{type:'end',milliseconds:at*2000}];
 const model=Timeline.build(ABC,source,tune,{});
 assert.equal(model.ok,true,model.error);assert.equal(model.entries.length,24);assert.equal(model.warnings.length,0,model.warnings.join());
 assert.equal(model.entries[1].chords.length,0,'Nothing before the first symbol');
 assert.equal(model.entries[5].chords.map(c=>c.name+c.inherited).join(),'Dtrue','Verse two keeps the chord that is heard');
 // The sound: silent before the first symbol, then D goes on into verse two.
 const roots=tune.setUpAudio({}).tracks.find(t=>t.huwabcPart==='bassVolume').filter(e=>e.cmd==='note');
 assert.ok(!roots.some(e=>e.start<1.25-1e-6));assert.ok(roots.some(e=>e.start>=3.25-1e-6&&e.start<4.25-1e-6));
});
test('drums and metronome keep one beat where a short bar meets the next pickup',()=>{
 const {before}=sound(head('D')+'|:"^3x"A|"D"d4|"A"e4|"D"d3:|\n',{bars:0},{drums:'pop',metronome:true});
 for(const part of ['drumVolume','metronomeVolume']){
  const notes=before.tracks.find(t=>t.huwabcPart===part).filter(e=>e.cmd==='note'),seen=new Set();
  for(const n of notes){const key=n.start.toFixed(4)+':'+n.pitch;assert.ok(!seen.has(key),part+' '+key+' sounds once');seen.add(key);}
  const bar=at=>notes.filter(n=>n.start>=at-1e-6&&n.start<at+1-1e-6).map(n=>(n.start-at).toFixed(3)+':'+n.pitch).sort().join(' ');
  for(let at=1.25;at<8;at++)assert.equal(bar(at),bar(.25),part+' bar at '+at);
 }
});
