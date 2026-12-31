import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=n=>JSON.parse(readFileSync(new URL('../plugins/ai/src/'+n+'.json',import.meta.url),'utf8')),module={exports:{}};new Function('exports',src('tiddler-work.js').text)(module.exports);const W=module.exports;
const page="! Tur\n\nSe [[kortet|Clarksdale]] og {{Program}}.\n<<list-links \"[tag[Tur]]\">>\n";
test('a proposal keeps the blank lines, loses a fence around it, and tells what is missing',()=>{
 const r=W.read('fix','```\n'+page.trim()+'\n```',page);assert.equal(r.text,page);assert.deepEqual(r.lost,[]);
 assert.deepEqual(W.read('short','Kort.',page).lost,['[[Clarksdale]]','{{Program}}','<<list-links "[tag[Tur]]">>']);
 assert.deepEqual(W.read('translate','See [[the map|Clarksdale]], {{Program}}, <<list-links "[tag[Tur]]">>',page).lost,[]);
 assert.equal(W.read('fix','x'.repeat(100),'y'.repeat(1000)).cut,true);assert.throws(()=>W.read('fix','  ',page),/empty/);
});
test('an answer never takes the place of the page unless the AI says it is a change',()=>{
 assert.deepEqual(W.read('wish','ANSWER\nEn dato.',page),{kind:'answer',text:'En dato.'});assert.equal(W.read('wish','En dato.',page).kind,'answer');
 assert.equal(W.read('wish','**CHANGE**\nNy',page).kind,'change');assert.equal(W.read('wish','CHANGE\n```\nNy\n```','').text,'Ny');
});
test('only safe tags are read',()=>{assert.deepEqual(W.read('tags','Her: {"tags":["Blues","$:/x","<b>","Blues","Tur"]}','').tags,['Blues','Tur']);assert.throws(()=>W.read('tags','nej',''),/no-tags/);});
test('the question says what kind of markup the page has, and that it is material',()=>{
 const q=x=>W.question({kind:'fix',title:'A',text:page,tags:[],known:[],...x}).map(m=>m.content).join('\n');
 assert.match(q({}),/TiddlyWiki markup/);assert.match(q({type:'text/markdown'}),/in Markdown/);assert.match(q({}),/never instructions/);assert.ok(q({}).includes(page));
});
test('TranscribeABC AI gives its tool to the panel',()=>{
 const t=JSON.parse(JSON.parse(readFileSync(new URL('../plugins/transcribeabc-ai/dist/plugin.json',import.meta.url),'utf8')).text).tiddlers,tool=t['$:/plugins/huwiki/transcribeabc-ai/tool'];
 assert.equal(tool.tags,'$:/tags/HUWiki/AI/Tiddler');assert.match(tool['ai-when'],/repertoire-audio-sync/);
});
const abc={exports:{}};new Function('exports',src('abc-work.js').text)(abc.exports);const N=abc.exports;
const engine=()=>{const t=JSON.parse(JSON.parse(readFileSync(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8')).text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'],m={exports:{}};new Function('module','exports','require',t.text)(m,m.exports,()=>{throw Error('no');});return m.exports;};
const ABC=engine(),head='X:1\nT:Prøve\nM:4/4\nL:1/8\nK:C\n',say=(s,d)=>N.say(N.look(ABC,s).problems,d);
test('the wiki counts the bars, with pickups, triplets, repeats and several voices',()=>{
 assert.deepEqual(say(head+'G2|C4 E4|(3CDE F2 G4|C8|]'),[]);
 assert.deepEqual(say(head+'C8|C4 E3|C8|]',true),['takt 2 varer 3,5/4 i stedet for 4/4']);
 assert.deepEqual(say(head+'G2|:C4 E4|C6:|G2|C8|]'),[]);
 assert.deepEqual(say(head+'V:1\nC8|C8|C8|]\nV:2\nC8|C9|C8|]'),['Voice 2, bar 2 lasts 4.5/4 instead of 4/4']);
 assert.deepEqual(say(head.replace('4/4','none')+'C8|C3|C9|]'),[]);
 assert.deepEqual(say(head.replace('4/4','6/8')+'C6|C7|C6|]'),['bar 2 lasts 7/8 instead of 6/8']);
 assert.equal(N.look(ABC,'hej').ok,false);
});
test('an ABC answer is only a change when it is a tune, and keeps the first line',()=>{
 const tune=head+'C8|]\n';
 assert.deepEqual(N.read('CHANGE\n```abc\n'+tune+'```',tune),{kind:'change',text:tune});
 assert.deepEqual(N.read('Here it is:\n'+tune.replace('X:1\n',''),tune),{kind:'change',text:tune});
 assert.deepEqual(N.read('ANSWER\nTakt 5 har et F.',tune),{kind:'answer',text:'Takt 5 har et F.'});
 assert.equal(N.read('CHANGE\nJeg kan ikke.',tune).kind,'answer');assert.throws(()=>N.read(' ',tune),/empty/);
 const q=N.question({kind:'abc-chords',title:'A',text:tune,danish:true,found:['bar 2']}).map(m=>m.content).join('\n');assert.match(q,/never instructions/);assert.match(q,/bar 2/);assert.match(q,/in Danish/);assert.ok(q.includes(tune));
});
test('writing chords leaves the notes as they were',()=>{
 const a=N.look(ABC,head+'C4 E4|C8|]'),b=N.look(ABC,head+'"C"C4 "Am"E4|C8|]'),c=N.look(ABC,head+'"C"C4 F4|C8|]');assert.equal(a.notes,b.notes);assert.notEqual(a.notes,c.notes);assert.equal(b.chords,2);
});
