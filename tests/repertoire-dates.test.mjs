import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
class Tiddler{constructor(...args){this.fields=Object.assign({},...args.map(a=>a?.fields||a));}}
const load=async(name,$tw)=>{const m={};runInNewContext(await readFile(new URL('../plugins/repertoire/src/'+name,import.meta.url),'utf8'),{exports:m,$tw,Date});return m;};
const store=()=>{const rows=new Map();return {allTitles:()=>[...rows.keys()],getTiddler:t=>rows.get(t),getTiddlerText:(t,f='')=>rows.get(t)?.fields.text??f,tiddlerExists:t=>rows.has(t),
 getCreationFields:()=>({created:'c'}),getModificationFields:()=>({modified:'m'}),addTiddler:t=>rows.set(t.fields.title,t),getTiddlerList:(t,f='list')=>JSON.parse(rows.get(t)?.fields[f]||'[]')};};
test('a setlist made in the wiki has both dates, and the newest day comes first',async()=>{
 const wiki=store(),model=await load('model.js',{Tiddler,utils:{stringifyList:JSON.stringify}}),add=f=>wiki.addTiddler(new Tiddler(f));
 add({title:'O','repertoire-kind':'orchestra',name:'Helles'});
 for(const [name,date] of [['28.11.2026 · Fest','2026-11-28'],['Sæt 2','2026-01-25'],['Sæt 1','2026-01-25'],['Alle numre','']])add({title:name,name,'repertoire-kind':'setlist','orchestra-title':'O',...(date?{'repertoire-event-date':date}:{})});
 const made=wiki.getTiddler(model.createSetlist(wiki,'O','04.01.2027 · Øveaften')).fields;
 assert.equal(made.created,'c');assert.equal(made.modified,'m');
 assert.deepEqual(Array.from(model.setlistsByDate(wiki,'O'),t=>t.fields.name),['04.01.2027 · Øveaften','28.11.2026 · Fest','Sæt 1','Sæt 2','Alle numre']);
});
test('a date is read from the name only when it is one',async()=>{
 const model=await load('model.js',{Tiddler,utils:{}}),day=name=>model.setlistDate({fields:{name}});
 for(const name of ['04.01.2027 · Øveaften','Øver 4/1-2027','4. 1. 2027','2027-01-04 jam'])assert.equal(day(name),'2027-01-04',name);
 for(const name of ['Sæt 1','45.13.2027','Jazz 2027','4. januar'])assert.equal(day(name),'',name);
});
test('imported tiddlers get the dates they lack and keep those they have',async()=>{
 const wiki=store(),m=await load('import-dates.js',{Tiddler}),run=f=>m.withDates(new Tiddler(f),wiki,'now').fields;
 assert.deepEqual([run({title:'A'}).created,run({title:'A'}).modified],['now','now']);
 assert.deepEqual([run({title:'A',modified:'x'}).created,run({title:'A',modified:'x'}).modified],['x','x']);
 assert.deepEqual([run({title:'A',created:'y',modified:'x'}).created,run({title:'A',created:'y'}).modified],['y','now']);
 wiki.addTiddler(new Tiddler({title:'B',created:'old'}));assert.equal(run({title:'B'}).created,'old');
 assert.equal(run({title:'$:/plugins/x'}).modified,undefined);
});
