import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url),read=x=>readFile(new URL(x,root)),json=async x=>JSON.parse(await read(x)),inside=p=>JSON.parse(p.text).tiddlers;
test('the packages are built from their sources',()=>{execFileSync(process.execPath,['scripts/build-file-uploads.mjs','--check'],{cwd:root});});
test('Saq Imtiaz\'s upload handler is byte for byte the pinned one, with licence and source',async()=>{
 const bytes=await read('plugins/file-uploads/src/upload-handler.js');
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),'ecdc78746210c680b653debb3ade5fb3d719184b');
 const plugin=await json('plugins/file-uploads/dist/plugin.json'),t=inside(plugin);
 assert.equal(t['$:/plugins/commons/file-uploads/uploadhandler.js'].text,bytes.toString());
 assert.equal(plugin.author,'Saq Imtiaz');assert.equal(plugin.license,'BSD-3-Clause');assert.match(t[plugin.title+'/license'].text,/Redistribution and use/);
});
test('file names are usable and unique',async()=>{
 const source=(await read('plugins/file-uploads-forge/src/safe.js')).toString(),exports={};
 new Function('exports','$tw',source)(exports,{config:{contentTypeInfo:{'image/png':{extension:'.png'},'image/jpeg':{extension:['.jpg','.jpeg']}}}});
 const used={},name=(t,type)=>exports.filename(t,type,used);
 assert.equal(name('Hvalen æøå','image/png'),'Hvalen æøå.png');assert.equal(name('hvalen ÆØÅ.png','image/png'),'hvalen ÆØÅ (2).png');
 assert.equal(name('a/b:c?.jpeg','image/jpeg'),'a-b-c-.jpeg');assert.equal(name('..','image/png'),'fil.png');
});
test('Forge offers both, in Danish and English',async()=>{
 const registry=await json('library/plugins/registry.json'),names=(await json('catalog/assembler-i18n.json')).packages;
 for(const title of ['$:/plugins/commons/file-uploads','$:/plugins/huwiki/file-uploads']){assert.ok(registry.items.some(x=>x.fields.title===title),title);assert.ok(names[title].da.description&&names[title].en.description);}
 assert.equal(registry.items.find(x=>x.fields.title==='$:/plugins/huwiki/file-uploads').fields.dependents,'$:/plugins/commons/file-uploads');
});
test('AudioSuite and File Uploads agree on how a recording is sent and read back',async()=>{
 const safe=inside(await json('plugins/file-uploads-forge/dist/plugin.json'))['$:/plugins/huwiki/file-uploads/safe.js'].text,abc=inside(await json('plugins/audiosuite-abc/dist/plugin.json')),forge=inside(await json('plugins/audiosuite-forge/dist/plugin.json'));
 const uses=[...Object.values(abc),...Object.values(forge)].map(t=>t.text||'').join('\n');
 for(const name of ['places','send','held','fetcher']){assert.ok(safe.includes('exports.'+name+'='),name);assert.match(uses,new RegExp('\\.'+name+'\\('),name);}
});
