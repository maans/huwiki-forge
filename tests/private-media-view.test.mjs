import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const at=p=>new URL('../plugins/'+p,import.meta.url);
const load=async(name,requires={})=>{const code=await readFile(at('media-services/src/'+name),'utf8'),exports={};new Function('exports','require',code)(exports,id=>requires[id]);return exports;};
const refs=await load('media-reference.js');
const views=await load('private-media-view.js',{'$:/plugins/huwiki/media-services/media-reference.js':refs});
class Element extends EventTarget{
 constructor(tag,doc){super();this.tag=tag;this.ownerDocument=doc;this.children=[];this.attrs={};this.classList={add(){},toggle(){},contains:()=>false};}
 append(...els){this.children.push(...els);}setAttribute(k,v){this.attrs[k]=v;}removeAttribute(k){delete this.attrs[k];}remove(){this.removed=true;}
 set src(v){this.url=v;queueMicrotask(()=>this.dispatchEvent(new Event('load')));}
}
const doc={createElement:t=>new Element(t,doc)};
const bytes=Buffer.alloc(5*1024*1024,7),revision=createHash('sha256').update(bytes).digest('hex');
function setup({size=bytes.length,hash=revision,data=bytes}={}){
 const ref={version:1,storage:'tiddlydock',id:'DriveFile12345',mime:'image/png',size,revision:hash},reads=[];let closed=0,opened=0;
 const fields=refs.tiddler(ref),host=new Element('div',doc);
 const wiki={getTiddler:t=>t==='Foto'?{fields}:undefined,getTiddlerText:()=> '$:/languages/da-DK'};
 const bridge={async openRangeReader(){opened++;return {async read(start,n){reads.push([start,n]);return new Uint8Array(data.subarray(start,start+n));},close(){closed++;}};}};
 return {view:views.mount(host,{wiki,title:'Foto',bridge}),host,reads,closed:()=>closed,opened:()=>opened};
}
const status=x=>x.host.children[1].textContent;
test('reads in bounded pieces, verifies the whole file and closes the reader',async()=>{
 const x=setup(),info=await x.view.ready;assert.equal(info.kind,'image');assert.match(info.url,/^blob:/);
 assert.deepEqual(x.reads,[[0,4194304],[4194304,1048576]]);assert.equal(x.closed(),1);x.view.destroy();
});
test('wrong content is never shown',async()=>{
 const x=setup({data:Buffer.alloc(bytes.length,8)});await assert.rejects(x.view.ready,/checksum/);
 assert.equal(x.host.children[0].children.length,0);assert.match(status(x),/kunne ikke læses/);assert.equal(x.closed(),1);
});
test('files above the memory limit are refused before any request',async()=>{
 const x=setup({size:views.limits.view+1});await assert.rejects(x.view.ready,/limit/);assert.equal(x.opened(),0);assert.match(status(x),/højst åbne 128 MB/);
});
test('closing while loading cancels and frees the reader',async()=>{
 const x=setup();x.view.destroy();await assert.rejects(x.view.ready,/cancelled/);assert.equal(x.closed(),x.opened());assert.equal(x.reads.length,0);assert.equal(x.host.children[0].children.length,0);
});
test('shared loader downloads once, shows it again at once, and checks access after ten minutes',async()=>{
 const ref={version:1,storage:'tiddlydock',id:'DriveFile12345',mime:'image/png',size:bytes.length,revision};let opens=0,reads=0,denied=false,time=0;
 const store=views.createStore({now:()=>time,bridge:{async openRangeReader(){opens++;if(denied)throw Error('revoked');return {async read(a,n){reads++;return new Uint8Array(bytes.subarray(a,a+n));},close(){}};}}}),signal=new AbortController().signal;
 const [a,b]=await Promise.all([store.load(ref,{signal}),store.load(ref,{signal})]);assert.equal(a,b);assert.equal(reads,2);assert.equal(opens,1);
 denied=true;time=599999;assert.equal(await store.load(ref,{signal}),a);assert.equal(opens,1);time=600000;await assert.rejects(store.load(ref,{signal}),/revoked/);assert.equal(reads,2);
});
