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
 const plugin=await json('plugins/file-uploads-forge/dist/plugin.json'),t=inside(plugin);
 assert.equal(t['$:/plugins/commons/file-uploads/uploadhandler.js'].text,bytes.toString());
 assert.match(plugin.author,/^Saq Imtiaz/);assert.match(plugin.license,/BSD-3-Clause/);assert.match(t[plugin.title+'/license'].text,/Redistribution and use/);
});
test('file names are usable and unique',async()=>{
 const source=(await read('plugins/file-uploads-forge/src/safe.js')).toString(),exports={};
 new Function('exports','$tw',source)(exports,{config:{contentTypeInfo:{'image/png':{extension:'.png'},'image/jpeg':{extension:['.jpg','.jpeg']}}}});
 const used={},name=(t,type)=>exports.filename(t,type,used);
 assert.equal(name('Hvalen æøå','image/png'),'Hvalen æøå.png');assert.equal(name('hvalen ÆØÅ.png','image/png'),'hvalen ÆØÅ (2).png');
 assert.equal(name('a/b:c?.jpeg','image/jpeg'),'a-b-c-.jpeg');assert.equal(name('..','image/png'),'fil.png');
});
test('Forge offers one plugin, in Danish and English',async()=>{
 const registry=await json('library/plugins/registry.json'),names=(await json('catalog/assembler-i18n.json')).packages;
 for(const title of ['$:/plugins/huwiki/file-uploads']){assert.ok(registry.items.some(x=>x.fields.title===title),title);assert.ok(names[title].da.description&&names[title].en.description);}
 assert.equal(registry.items.filter(x=>/upload/i.test(x.fields.title+x.fields.name)).length,1,'only one upload plugin');
});
test('AudioSuite and File Uploads agree on how a recording is sent and read back',async()=>{
 const safe=inside(await json('plugins/file-uploads-forge/dist/plugin.json'))['$:/plugins/huwiki/file-uploads/safe.js'].text,abc=inside(await json('plugins/audiosuite-abc/dist/plugin.json')),forge=inside(await json('plugins/audiosuite-forge/dist/plugin.json'));
 const uses=[...Object.values(abc),...Object.values(forge)].map(t=>t.text||'').join('\n');
 for(const name of ['places','send','held','fetcher']){assert.ok(safe.includes('exports.'+name+'='),name);assert.match(uses,new RegExp('\\.'+name+'\\('),name);}
});
test('a wiki on Node.js takes files into its folder, and nothing else',async()=>{
 const {createServer,request}=await import('node:http'),fs=await import('node:fs/promises'),path=await import('node:path'),os=await import('node:os');
 const {createRequire}=await import('node:module'),route={};new Function('exports','require',(await read('plugins/file-uploads-forge/src/server.js')).toString())(route,createRequire(import.meta.url));
 const wiki=await fs.mkdtemp(path.join(os.tmpdir(),'wiki-')),files=path.join(wiki,'files');
 const server=createServer((q,r)=>{const m=route.path.exec(q.url);if(!m||!route.methods.includes(q.method)){r.writeHead(404);return r.end();}route.handler(q,r,{params:[m[1]],boot:{wikiPath:wiki}});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/files/';
 const put=async(name,body)=>{const r=await fetch(base+name,{method:'PUT',body});return [r.status,await r.json().catch(()=>null)];};
 try{
  assert.deepEqual(await put('',''),[200,{'file-uploads':1}]);
  const [status,first]=await put(encodeURIComponent('Bro æøå+1.pdf'),'noder');assert.equal(status,201);assert.deepEqual(first,{name:'Bro æøå+1.pdf',size:5,sha256:createHash('sha256').update('noder').digest('hex')});
  assert.equal((await put(encodeURIComponent('Bro æøå+1.pdf'),'noder'))[1].name,'Bro æøå+1.pdf');assert.equal((await put(encodeURIComponent('Bro æøå+1.pdf'),'andre'))[1].name,'Bro æøå+1 (2).pdf');
  for(const bad of ['..%2Ftiddlywiki.info','%2Fetc%2Fx','..','.skjult','a%00b','a%5Cb','%E0%A4%A'])assert.ok([400,404,405].includes((await put(bad,'x'))[0]),bad);
  assert.equal(await fs.readFile(path.join(files,'Bro æøå+1.pdf'),'utf8'),'noder');
  // A connection that breaks leaves nothing behind
  await new Promise(done=>{const q=request(base+'halv.mp4',{method:'PUT',headers:{'Content-Length':1000000}});q.on('error',()=>setTimeout(done,150));q.write('x'.repeat(1000));setTimeout(()=>q.destroy(),50);});
  assert.deepEqual((await fs.readdir(files)).sort(),['Bro æøå+1 (2).pdf','Bro æøå+1.pdf']);assert.deepEqual(await fs.readdir(wiki),['files']);
 }finally{server.close();await fs.rm(wiki,{recursive:true});}
});
