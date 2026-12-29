import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url),json=async x=>JSON.parse(await readFile(new URL(x,root),'utf8')),inside=p=>JSON.parse(p.text).tiddlers;
test('the packages are built from their sources',()=>{execFileSync(process.execPath,['scripts/build-lightbox.mjs','--check'],{cwd:root});});
test('upstream tiddlers are unchanged; licence, author and source are added',async()=>{
 for(const name of ['lightbox','photo-gallery']){
  const before=inside(await json('plugins/'+name+'/src/upstream-plugin.json')),plugin=await json('plugins/'+name+'/dist/plugin.json'),after=inside(plugin);
  for(const [title,t] of Object.entries(before))assert.deepEqual(after[title],t);
  assert.deepEqual(Object.keys(after).filter(x=>!before[x]),[plugin.title+'/license']);
  assert.match(after[plugin.title+'/license'].text,/UnaMesa Association[\s\S]*Redistribution and use/);
  assert.equal(plugin.license,'BSD-3-Clause');assert.equal(plugin.author,'Saq Imtiaz');assert.match(plugin.source,/saqimtiaz/);
 }
});
test('every upstream text has a Danish version with the same variables',async()=>{
 const own=inside(await json('plugins/lightbox-forge/dist/plugin.json'));let n=0;
 for(const name of ['lightbox','photo-gallery'])for(const [title,t] of Object.entries(inside(await json('plugins/'+name+'/dist/plugin.json')))){
  if(!title.includes('/language/en-GB/'))continue;
  const danish=own[title.replace('/en-GB/','/da-DK/')];assert.ok(danish?.text,title);n++;
  assert.deepEqual(danish.text.match(/<<[^>]+>>/g),t.text.match(/<<[^>]+>>/g));
 }
 assert.ok(n>80);
});
test('Forge offers them, with both dependencies',async()=>{
 const registry=await json('library/plugins/registry.json'),names=(await json('catalog/assembler-i18n.json')).packages;
 for(const title of ['$:/plugins/tiddlywiki/lightbox','$:/plugins/tiddlywiki/photo-gallery','$:/plugins/huwiki/lightbox']){assert.ok(registry.items.some(x=>x.fields.title===title),title);assert.ok(names[title].da.description&&names[title].en.description);}
 assert.equal(registry.items.find(x=>x.fields.title==='$:/plugins/huwiki/lightbox').fields.dependents,'$:/plugins/tiddlywiki/lightbox $:/plugins/tiddlywiki/photo-gallery');
});
