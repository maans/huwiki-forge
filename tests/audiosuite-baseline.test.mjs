import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
const get=async p=>JSON.parse(await readFile(new URL('../plugins/audiosuite/'+p,import.meta.url),'utf8'));
const upstream=await get('src/upstream-plugin.json');
const dist=await get('staging/plugin.json');
const titles=JSON.parse(dist.text).tiddlers;
const prefix='$:/plugins/NoteStreams/AudioSuite';
test('upstream payload and author license preserved',()=>{
 assert.equal(dist.title,prefix); assert.equal(dist.version,'0.0.3');assert.equal(dist.license,'MIT');
 assert.equal(dist.text,upstream.text);assert.equal(Object.keys(titles).length,42);
 assert.match(titles[prefix+'/license'].text,/Thomas E\. Tuoti/);
});
test('demo media and API credential excluded',()=>{
 assert.ok(Object.values(titles).every(t=>! /^(audio|video)\//.test(t.type||'')));
 assert.equal(titles[prefix+'/configuration/transcriptions/api-key'].text.trim(),'');
});
test('all plugin JavaScript modules parse',()=>{
 const modules=Object.values(titles).filter(t=>t.type==='application/javascript');assert.equal(modules.length,17);
 for(const mod of modules) new Script(mod.text,{filename:mod.title});
});
