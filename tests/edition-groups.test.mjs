import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const json=async p=>JSON.parse(await readFile(new URL('../'+p,import.meta.url),'utf8'));
const catalog=await json('catalog/editions.json'),visible=catalog.editions.filter(e=>!e.home?.hidden);
test('every edition belongs to a group with a name and a description in both languages',()=>{
 const ids=catalog.groups.map(g=>g.id);assert.equal(new Set(ids).size,ids.length);
 for(const g of catalog.groups){for(const f of ['nameDa','nameEn','descriptionDa','descriptionEn'])assert.ok(g[f],g.id+' '+f);assert.ok(visible.some(e=>e.home.group===g.id),g.id+' is empty');}
 for(const e of catalog.editions)assert.ok(ids.includes(e.home?.group),e.id);
 const order=visible.map(e=>e.home.order);assert.equal(new Set(order).size,order.length,'no two cards share a place');
});
test('the front page shows the same groups as the catalogue',async()=>{
 const text=JSON.stringify(await json('editions/forge/tiddlers/edition-groups.json'));for(const g of catalog.groups)assert.ok(text.includes(g.nameEn)&&text.includes(g.nameDa),g.id);
});
test('TranscribeABC meets the visitor in Danish and English, with answers to its examples',async()=>{
 const tiddlers=await json('editions/transcribeabc/tiddlers/start.json'),tunes=await json('plugins/transcribeabc-examples/src/tunes.json');
 for(const t of tiddlers.filter(t=>!t.title.startsWith('$:/')))assert.match(t.text,/^<%if \[\{\$:\/language\}prefix\[\$:\/languages\/da\]\] %>[\s\S]+<%else%>[\s\S]+<%endif%>/,t.title);
 for(const t of tiddlers){const english=/<%else%>([\s\S]*?)<%endif%>/.exec(t.text||'');if(english)assert.doesNotMatch(english[1].replace(/AudioSuite · Værksted/g,''),/[æøåÆØÅ]/,t.title);}
 const notes=abc=>abc.split('\n').filter(l=>l&&!/^\w:/.test(l)).join('').replace(/\s/g,'');
 for(const tune of tunes){const title=/^T:(.*)$/m.exec(tune.abc)[1],answer=tiddlers.find(t=>t.title===title+' · finished');assert.ok(tiddlers.some(t=>t.title===title));assert.equal(notes(answer['abc-source']),notes(tune.abc));assert.equal(JSON.parse(answer['repertoire-audio-sync']).length,8);assert.equal(answer['repertoire-audio'],title+' · recording');}
});
