import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async(name,deps={})=>{const code=await readFile(new URL('../plugins/media-services/src/'+name,import.meta.url),'utf8'),exports={};new Function('exports','require',code)(exports,id=>deps[id]);return exports;};
const refs=await load('media-reference.js'),importer=await load('direct-media-import.js',{'$:/plugins/huwiki/media-services/media-reference.js':refs});
const file=new File([new Uint8Array(5*1024*1024)],'test.pdf',{type:'application/pdf'}),reference={version:1,storage:'tiddlydock',id:'DriveFile12345',mime:file.type,size:file.size,revision:'a'.repeat(64)};
function setup({ready=true,confirmed=true,collision=false,cancel=false,existing=false}={}){
 let writes=[],calls=0,present=existing;const controller=new AbortController();
 const wiki={getTiddler:()=>present?{fields:{title:'PDF',text:'existing'}}:null};
 const bridge={async getStatus(){return {canUpload:ready,destinationSelected:ready,maxSize:1024*1024*1024};},async uploadFile(){calls++;if(collision)present=true;if(cancel)controller.abort();return {confirmed,readable:true,reference};}};
 return {opts:{wiki,bridge,file,title:'PDF',signal:controller.signal,writeReference:f=>writes.push(f)},writes,calls:()=>calls};
}
test('large direct import writes only confirmed reference, not binary source',async()=>{const x=setup(),fields=await importer.importFile(x.opts);assert.equal(x.writes.length,1);assert.equal(fields.text,'');assert.equal(fields._canonical_uri,'https://drive.google.com/file/d/DriveFile12345/preview');assert.deepEqual(refs.fromTiddler(fields),reference);});
test('unverified upload, cancellation, denied host or title collision cannot write tiddler',async()=>{for(const cfg of [{ready:false},{confirmed:false},{collision:true},{cancel:true},{existing:true}]){const x=setup(cfg);await assert.rejects(importer.importFile(x.opts));assert.equal(x.writes.length,0);if(cfg.existing||cfg.ready===false)assert.equal(x.calls(),0);}});
test('address: beside the wiki when possible, otherwise Google\'s own; never two files with one address',()=>{
 const png={...reference,mime:'image/png'},at=o=>refs.address(png,o);
 assert.equal(at({name:'Hvalen æ.png',beside:true}),'./Hvalen%20%C3%A6.png');assert.equal(at({name:'a.png',beside:true,taken:()=>true}),'https://drive.google.com/thumbnail?id=DriveFile12345&sz=w2000');
 for(const name of ['a:b.png','.skjult','x/y.png',''])assert.match(at({name,beside:true}),/^https:/);assert.match(at({name:'a.png'}),/^https:/);
 const t=refs.tiddler(png,{name:'a.png',beside:true});assert.deepEqual(t,{type:'image/png',text:'',_canonical_uri:'./a.png','drive-file-id':'DriveFile12345','drive-file-size':String(file.size),'drive-file-sha256':'a'.repeat(64)});
 assert.deepEqual(refs.fromTiddler(t),png);assert.throws(()=>refs.fromTiddler({...t,_canonical_uri:'https://example.org/a.png'}));assert.throws(()=>refs.fromTiddler({...t,text:'x'}));
});
const store=tiddlers=>{const m=new Map(Object.entries(tiddlers).map(([title,f])=>[title,{title,...f}]));return {m,getTiddler:t=>m.has(t)?{fields:m.get(t)}:undefined,filterTiddlers:q=>{const u=/^\[field:_canonical_uri\[(.*?)\]/.exec(q);return [...m.values()].filter(f=>u?f._canonical_uri===u[1]:q.startsWith('[has[drive')?f['drive-file-id']||f['forge-media-ref']:f['forge-media-ref']).map(f=>f.title);}};};
const legacy={type:reference.mime,text:'',_canonical_uri:'tiddlydock-media:'+reference.id,'forge-media-ref':JSON.stringify(reference),'av-file-id':reference.id,'av-mime':reference.mime,'forge-media-pending':'no',caption:'Min'};
test('tiddlers from the first test editions are read and converted; unreachable or changed files are left alone',async()=>{
 const wiki=store({Node:legacy});assert.deepEqual(refs.find(wiki,legacy._canonical_uri).ref,reference);const write=f=>wiki.m.set(f.title,f);
 for(const describe of [async()=>{throw Error('HTTP 404');},async()=>({name:'n.pdf',beside:true,reference:{...reference,revision:'b'.repeat(64)}})])assert.deepEqual(await importer.convert({wiki,describe,writeReference:write}),[]);
 assert.deepEqual(await importer.convert({wiki,describe:async()=>({name:'n.pdf',beside:true,reference:Object.fromEntries(Object.entries(reference).reverse())}),writeReference:write}),['Node']);
 assert.deepEqual(wiki.m.get('Node'),{title:'Node',caption:'Min',...refs.tiddler(reference,{name:'n.pdf',beside:true})});
});
