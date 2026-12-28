import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async(name,requires={})=>{const code=await readFile(new URL('../plugins/media-services/src/'+name,import.meta.url),'utf8'),exports={};new Function('exports','require',code)(exports,id=>requires[id]);return exports;};
const refs=await load('media-reference.js'),{install,collect}=await load('media-access.js',{'$:/plugins/huwiki/media-services/media-reference.js':refs});
const file=(id,o={})=>{const r={version:1,storage:'tiddlydock',id,mime:'image/png',size:5,revision:'a'.repeat(64),...o};return {type:r.mime,_canonical_uri:refs.uri(r),...refs.fields(r)};};
function world(tiddlers,lacks){
 const store=new Map(Object.entries(tiddlers)),redrawn=[],asked=[],states=[];let listener,answer=x=>x.map(r=>({id:r.id,status:'ok'}));
 const wiki={getTiddler:t=>store.has(t)?{fields:store.get(t)}:undefined,filterTiddlers:()=>[...store.keys()].filter(t=>store.get(t)['forge-media-ref']),clearCache(){},enqueueTiddlerEvent:t=>redrawn.push(t),addEventListener:(_,f)=>{listener=f;},removeEventListener(){}};
 const access={async missing(l){asked.push(l.map(r=>r.id));return l.filter(r=>lacks.has(r.id));},async request(l){const r=answer(l);for(const x of r||[])if(x.status==='ok')lacks.delete(x.id);return r;}};
 return {access,it:install({wiki,access,onState:s=>states.push(s)}),wiki,store,redrawn,asked,now:()=>states.at(-1),reply:f=>{answer=f;},change:t=>listener({[t]:{modified:true}})};
}
const settle=()=>new Promise(r=>setTimeout(r,5));
test('counts files once and redraws only the tiddlers that got access',async()=>{
 const x=world({A:file('FileOne12345'),B:file('FileOne12345'),C:file('FileTwo12345'),Text:{text:'x'},Bad:{'forge-media-ref':'{'}},new Set(['FileOne12345','FileTwo12345']));
 assert.equal(collect(x.wiki).size,2);await x.it.ready;assert.equal(x.now().count,2);assert.deepEqual(x.now().titles,['A','C']);
 const c=JSON.parse(x.store.get('C')['forge-media-ref']);assert.equal(x.it.lacks(c),true);
 x.reply(l=>l.map(r=>({id:r.id,status:r.id==='FileOne12345'?'ok':'skipped'})));await x.it.request();await settle();
 assert.deepEqual(x.redrawn,['A','B']);assert.equal(x.now().count,1);assert.deepEqual(x.now().note,{kind:'skipped',titles:['C']});
 x.reply(l=>l.map(r=>({id:r.id,status:'ok'})));await x.it.request();await settle();assert.equal(x.now().count,0);assert.equal(x.it.lacks(c),false);
});
test('new files are asked about alone; removed files no longer count',async()=>{
 const x=world({A:file('FileOne12345')},new Set(['FileTwo12345']));await x.it.ready;assert.equal(x.now().count,0);
 x.store.set('C',file('FileTwo12345'));x.change('C');await settle();assert.deepEqual(x.asked,[['FileOne12345'],['FileTwo12345']]);assert.equal(x.now().count,1);
 x.store.delete('C');x.change('C');await settle();assert.equal(x.now().count,0);
});
test('cancel, changed files and errors keep the count and say why',async()=>{
 const x=world({A:file('FileOne12345')},new Set(['FileOne12345']));await x.it.ready;
 x.reply(()=>null);await x.it.request();await settle();assert.equal(x.now().note,null);assert.equal(x.now().count,1);
 x.reply(l=>[{id:l[0].id,status:'changed'}]);await x.it.request();await settle();assert.equal(x.now().note.kind,'changed');
 x.reply(()=>{throw Error('blocked');});await x.it.request();await settle();assert.equal(x.now().note.kind,'closed');assert.equal(x.now().busy,false);assert.deepEqual(x.redrawn,[]);
});
test('own files that others cannot see are named until they are shared',async()=>{
 const x=world({A:file('FileOne12345'),B:file('FileTwo12345')},new Set(['FileTwo12345'])),ref=JSON.parse(x.store.get('A')['forge-media-ref']);let hidden=true;const asked=[];
 x.access.unshared=async l=>{asked.push(l.map(r=>r.id));return hidden?l:[];};await x.it.check();await settle();
 assert.deepEqual(x.now().unshared,['A']);assert.equal(x.it.isUnshared(ref),true);assert.deepEqual(asked.at(-1),['FileOne12345']);assert.deepEqual(x.redrawn,['A']);
 hidden=false;await x.it.checkSharing();assert.deepEqual(x.now().unshared,[]);assert.deepEqual(x.redrawn,['A','A']);
});
