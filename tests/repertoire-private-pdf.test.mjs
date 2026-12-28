import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async(name,requires={})=>{const code=await readFile(new URL('../plugins/media-services/src/'+name,import.meta.url),'utf8'),exports={};new Function('exports','require',code)(exports,id=>requires[id]);return exports;};
const refs=await load('media-reference.js');
const ref={version:1,storage:'tiddlydock',id:'DriveFile12345',mime:'application/pdf',size:50*1024*1024,revision:'a'.repeat(64)},source=refs.uri(ref),fields={type:'application/pdf',_canonical_uri:source,...refs.fields(ref)};
class Element{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.parentNode=null;this.clientWidth=1000;this.style={setProperty:(name,value)=>this.style[name]=value};this.attrs={};this.hidden=false;this.events=new Map();const classes=new Set();this.classList={add:x=>classes.add(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x),contains:x=>classes.has(x)};}
 setAttribute(k,v){this.attrs[k]=v;}
 appendChild(el){el.parentNode=this;this.children.push(el);return el;}
 get firstChild(){return this.children[0]||null;}
 removeChild(el){this.children.splice(this.children.indexOf(el),1);el.parentNode=null;}
 remove(){if(this.parentNode)this.parentNode.removeChild(this);}
 querySelectorAll(tag){return this.children.flatMap(el=>[...(el.tagName===tag?[el]:[]),...el.querySelectorAll(tag)]);}
 addEventListener(type,fn){this.events.set(type,fn);}
 removeEventListener(type){this.events.delete(type);}
}
function fixture({wrong=false,missing=false,conflict=false,slow=false,deny=false}={}){
 const doc={defaultView:{devicePixelRatio:2},createElement(tag){return new Element(tag,this);}},host=doc.createElement('main');
 const wiki={filterTiddlers:q=>{assert.equal(q,'[field:_canonical_uri['+source+']]');return missing?[]:conflict?['PDF','PDF2']:['PDF'];},getTiddler:title=>({fields:title==='PDF2'?{...fields,...refs.fields({...ref,revision:'b'.repeat(64)})}:fields}),getTiddlerText:()=>'$:/languages/da-DK'};
 let closes=0,cancels=0,opens=0,rendered=[],pending=[],states=[],boundaries=[],readyEvents=0;
 const reader={reference:wrong?{...ref,revision:'b'.repeat(64)}:ref,close(){closes++;}};
 const pdf={numPages:5,async getPage(p){return {getViewport:({scale})=>({width:600*scale,height:800*scale}),render({canvas}){rendered.push({p,width:canvas.width,height:canvas.height});let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});if(slow)pending.push({resolve,reject});else resolve();return {promise,cancel(){cancels++;reject(Error('Cancelled'));}};}};}};
 const range={open(){opens++;return {ready:deny?Promise.reject(Error('Denied')):Promise.resolve(pdf),guard:p=>p,close:()=>reader.close()};}};
 const options={wiki,source,title:'Test PDF',spread:2,privatePdfProvider:{openReader:async()=>reader,loadPdfjs:async()=>({})},onState:s=>states.push(s),onReady:()=>readyEvents++,onBoundary:d=>boundaries.push(d)};
 return {doc,host,options,range,states,boundaries,rendered,pending,stats:()=>({closes,cancels,opens,readyEvents})};
}
const moduleFor=f=>load('repertoire-private-pdf.js',{'$:/plugins/huwiki/media-services/media-reference.js':refs,'$:/plugins/huwiki/media-services/pdf-range.js':f.range});
const tick=()=>new Promise(r=>setImmediate(r));
test('private route uses existing pager contract: spreads, go, next, previous, fullscreen and boundary',async()=>{const f=fixture(),m=await moduleFor(f),pager=m.route(f.host,f.options,()=>{throw Error('legacy should not run');});await tick();assert.deepEqual(pager.info(),{page:1,count:5,shown:2,mode:'spread',ready:true,external:false});assert.deepEqual(f.rendered.map(x=>x.p),[1,2]);assert.equal(f.stats().readyEvents,1);assert.equal(pager.next(),true);await tick();assert.deepEqual(f.rendered.map(x=>x.p),[1,2,3,4]);pager.setSpread(1);await tick();assert.equal(pager.info().shown,1);pager.go(4);await tick();assert.equal(pager.next(),false);assert.deepEqual(f.boundaries,[1]);pager.setFullscreen(true);assert.equal(pager.element.classList.contains('huwrep-embedded-pdf-fullscreen'),true);assert.ok(f.rendered.every(x=>x.width*x.height<=2000000));pager.destroy();assert.equal(f.host.children.length,0);assert.equal(f.stats().closes,1);});
test('existing HTTP, Drive and embedded PDF sources delegate unchanged',async()=>{const f=fixture(),m=await moduleFor(f);for(const source of ['https://drive.google.com/file/d/test/view','pdf/example.pdf','data:application/pdf;base64,abc#huwiki-embedded-pdf=PDF']){const options={...f.options,source};const result=m.route(f.host,options,(host,actual)=>{assert.equal(host,f.host);assert.equal(actual,options);return 'legacy';});assert.equal(result,'legacy');}assert.equal(f.host.children.length,0);});
test('missing/conflicting reference, wrong reader identity and unavailable provider fail closed',async()=>{for(const cfg of [{missing:true},{conflict:true},{wrong:true},{deny:true},{}]){const f=fixture(cfg),m=await moduleFor(f);if(!Object.keys(cfg).length)delete f.options.privatePdfProvider;const pager=m.route(f.host,f.options,()=>{throw Error('No fallback');});await tick();assert.equal(pager.info().ready,false);assert.equal(f.host.children[1].classList.contains('huwrep-error'),true);assert.equal(f.rendered.length,0);pager.destroy();}});
test('rapid page switch cancels older render; destroy cancels pending page and removes canvases',async()=>{const f=fixture({slow:true}),m=await moduleFor(f),pager=m.mount(f.host,f.options);await tick();assert.deepEqual(f.rendered.map(x=>x.p),[1]);pager.go(3);await tick();assert.deepEqual(f.rendered.map(x=>x.p),[1,4]);assert.equal(f.stats().cancels,1);pager.destroy();await tick();assert.equal(f.stats().cancels,2);assert.equal(f.host.children.length,0);assert.equal(f.stats().closes,1);});
