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
