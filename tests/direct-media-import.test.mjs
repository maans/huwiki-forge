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
test('large direct import writes only confirmed reference, not binary source',async()=>{const x=setup(),fields=await importer.importFile(x.opts);assert.equal(x.writes.length,1);assert.equal(fields.text,'');assert.equal(fields._canonical_uri,'tiddlydock-media:DriveFile12345');assert.deepEqual(refs.fromTiddler(fields),reference);});
test('unverified upload, cancellation, denied host or title collision cannot write tiddler',async()=>{for(const cfg of [{ready:false},{confirmed:false},{collision:true},{cancel:true},{existing:true}]){const x=setup(cfg);await assert.rejects(importer.importFile(x.opts));assert.equal(x.writes.length,0);if(cfg.existing||cfg.ready===false)assert.equal(x.calls(),0);}});
