import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async(name,requires={})=>{const code=await readFile(new URL('../plugins/media-services/src/'+name,import.meta.url),'utf8'),exports={};new Function('exports','require',code)(exports,id=>requires[id]);return exports;};
const refs=await load('media-reference.js'),views=await load('private-media-view.js',{'$:/plugins/huwiki/media-services/media-reference.js':refs});
const {install,collect}=await load('media-access.js',{'$:/plugins/huwiki/media-services/media-reference.js':refs,'$:/plugins/huwiki/media-services/private-media-view.js':views});
function dom(){
 const doc={},make=tag=>({tag,children:[],textContent:'',append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},setAttribute(){},remove(){doc.body.children=doc.body.children.filter(x=>x!==this);}});
 doc.createElement=make;doc.body=make('body');return doc;
}
const file=(id,o={})=>{const r={version:1,storage:'tiddlydock',id,mime:'image/png',size:5,revision:'a'.repeat(64),...o};return {type:r.mime,_canonical_uri:refs.uri(r),...refs.fields(r)};};
function world(tiddlers,lacks){
 const doc=dom(),store=new Map(Object.entries(tiddlers)),redrawn=[],asked=[];let listener,answer=x=>x.map(r=>({id:r.id,status:'ok'}));
 const wiki={getTiddlerText:()=>'$:/languages/da-DK',getTiddler:t=>store.has(t)?{fields:store.get(t)}:undefined,filterTiddlers:()=>[...store.keys()].filter(t=>store.get(t)['forge-media-ref']),clearCache(){},enqueueTiddlerEvent:t=>redrawn.push(t),addEventListener:(_,f)=>{listener=f;},removeEventListener(){}};
 const access={async missing(l){asked.push(l.map(r=>r.id));return l.filter(r=>lacks.has(r.id));},async request(l){const r=answer(l);for(const x of r||[])if(x.status==='ok')lacks.delete(x.id);return r;}};
 const bar=()=>doc.body.children[0];
 return {it:install({wiki,access,document:doc}),wiki,store,redrawn,asked,bar,texts:()=>bar()?.children.filter(x=>x.tag==='p').map(x=>x.textContent),press:n=>bar().children.filter(x=>x.tag==='button')[n].onclick(),reply:f=>{answer=f;},change:t=>listener({[t]:{modified:true}})};
}
const settle=()=>new Promise(r=>setTimeout(r,5));
test('one message for all missing files; it goes away and redraws only what was given',async()=>{
 const x=world({A:file('FileOne12345'),B:file('FileOne12345'),C:file('FileTwo12345'),Text:{text:'x'},Bad:{'forge-media-ref':'{'}},new Set(['FileOne12345','FileTwo12345']));
 assert.equal(collect(x.wiki).size,2);await x.it.ready;assert.match(x.texts()[0],/^Du mangler adgang til 2 filer/);
 x.reply(l=>l.map(r=>({id:r.id,status:r.id==='FileOne12345'?'ok':'skipped'})));await x.press(0);await settle();
 assert.deepEqual(x.redrawn,['A','B']);assert.match(x.texts()[0],/1 fil i wikien: C/);assert.match(x.texts()[1],/Ikke valgt: C\. .*ikke delt med dig/);
 x.reply(l=>l.map(r=>({id:r.id,status:'ok'})));await x.press(0);await settle();assert.equal(x.bar(),undefined);
});
test('no message without missing files; new files are asked about alone, also after Not now',async()=>{
 const x=world({A:file('FileOne12345')},new Set(['FileTwo12345','FileSix12345']));await x.it.ready;assert.equal(x.bar(),undefined);
 x.store.set('C',file('FileTwo12345'));x.change('C');await settle();assert.deepEqual(x.asked,[['FileOne12345'],['FileTwo12345']]);
 x.press(1);assert.equal(x.bar(),undefined);x.change('A');await settle();assert.equal(x.bar(),undefined);
 x.store.set('D',file('FileSix12345'));x.change('D');await settle();assert.match(x.texts()[0],/2 filer/);
 x.store.delete('D');x.change('D');await settle();assert.match(x.texts()[0],/1 fil/);
});
test('cancel, changed files and errors keep the message and explain',async()=>{
 const x=world({A:file('FileOne12345')},new Set(['FileOne12345']));await x.it.ready;
 x.reply(()=>null);await x.press(0);await settle();assert.match(x.texts()[1],/Klik på Giv adgang/);
 x.reply(l=>[{id:l[0].id,status:'changed'}]);await x.press(0);await settle();assert.match(x.texts()[1],/A er ændret på Drev/);
 x.reply(()=>{throw Error('blocked');});await x.press(0);await settle();assert.match(x.texts()[1],/kunne ikke åbnes/);assert.deepEqual(x.redrawn,[]);
});
