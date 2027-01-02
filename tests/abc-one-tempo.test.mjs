import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
class Tiddler{constructor(...args){this.fields=Object.assign({},...args.map(a=>a?.fields||a));}}
const src=p=>readFile(new URL('../plugins/'+p,import.meta.url),'utf8');
async function fixture(){
 const rows=new Map(),tempo={},model={},$tw={Tiddler,utils:{stringifyList:JSON.stringify}};
 const wiki={allTitles:()=>[...rows.keys()],getTiddler:t=>rows.get(t),getTiddlerText:(t,f='')=>rows.get(t)?.fields.text??f,tiddlerExists:t=>rows.has(t),getCreationFields:()=>({}),getModificationFields:()=>({modified:'now'}),addTiddler:t=>rows.set(t.fields.title,t),getTiddlerList:(t,f='list')=>JSON.parse(rows.get(t)?.fields[f]||'[]')};
 const require=name=>{if(name.endsWith('/tempo.js'))return tempo;if(name.endsWith('/repertoire/model.js'))return model;if(name.endsWith('/live-score.js'))return {soundingOffset:()=>0};throw Error(name);};
 runInNewContext(await src('abc/src/tempo.js'),{exports:tempo,require,$tw});runInNewContext(await src('repertoire/src/model.js'),{exports:model,require,$tw});
 const add=f=>wiki.addTiddler(new Tiddler(f)),get=(t,f)=>wiki.getTiddler(t).fields[f],q=t=>tempo.header(get(t,'abc-source'));
 const abc=(t,l='1/8')=>`X:1\nT:Samba\nM:4/4\nL:${l}\nQ:${t}\nK:Cm\nGG|c8|\n`;
 add({title:'O','repertoire-kind':'orchestra',name:'Helles'});
 add({title:'Samba','repertoire-kind':'piece','repertoire-tempo':'1/4=72','abc-source':abc('1/4=72')});
 add({title:'Samba · Leadsheet','repertoire-work-title':'Samba','abc-source':abc('1/4=72')});
 add({title:'Samba · Langsom','repertoire-work-title':'Samba','abc-source':abc('1/4=50')});
 add({title:'I','repertoire-kind':'orchestra-item','orchestra-title':'O','music-title':'Samba','repertoire-tempo':'1/4=72'});
 add({title:'S','repertoire-kind':'setlist','orchestra-title':'O',list:'["I"]','repertoire-overrides':'{"I":{"tempo":"1/4=72","notation":{"capo":3}}}'});
 return {wiki,tempo,model,add,get,q,abc};
}
const effective=f=>f.model.effective(f.wiki,'S','I').tempo;
test('an edited Q: line is followed by the sheets and the agreements',async()=>{
 const f=await fixture(),old=f.wiki.getTiddler('Samba'),next=f.tempo.edited(f.wiki,new Tiddler(old,{'abc-source':f.abc('1/4=144')}),old);f.wiki.addTiddler(next);
 assert.equal(f.get('Samba','repertoire-tempo'),'1/4=144');assert.equal(f.q('Samba · Leadsheet'),'1/4=144');
 assert.equal(f.q('Samba · Langsom'),'1/4=50','an arrangement with its own tempo keeps it');
 assert.equal(effective(f),'1/4=144');assert.deepEqual(JSON.parse(f.get('S','repertoire-overrides')),{I:{notation:{capo:3}}});
});
test('an old agreement no longer hides a tempo that was edited before',async()=>{
 const f=await fixture();f.add({title:'Samba','repertoire-kind':'piece','repertoire-tempo':'1/4=72','abc-source':f.abc('1/4=144')});f.add({...f.wiki.getTiddler('S').fields,'repertoire-overrides':'{}'});
 assert.equal(effective(f),'1/4=72');
 const old=f.wiki.getTiddler('Samba');f.wiki.addTiddler(f.tempo.edited(f.wiki,new Tiddler(old,{'abc-source':f.abc('1/4=140')}),old));assert.equal(effective(f),'1/4=140');assert.equal(f.q('Samba · Leadsheet'),'1/4=140');
});
test('the mixer tempo is saved in the tune',async()=>{
 const f=await fixture();f.add({...f.wiki.getTiddler('S').fields,'repertoire-overrides':'{}'});
 const saved=f.model.saveTempo(f.wiki,'S','I','Samba',{ratio:100/72,bpm:100,unit:.25});
 assert.ok(saved.includes('Samba')&&saved.includes('I'));assert.equal(f.q('Samba'),'1/4=100');assert.equal(effective(f),'1/4=100');assert.equal(f.q('Samba · Leadsheet'),'1/4=100');
});
test('a tempo agreed for one set is changed in that set only',async()=>{
 const f=await fixture();f.add({...f.wiki.getTiddler('S').fields,'repertoire-overrides':'{"I":{"tempo":"1/4=90"}}'});
 f.model.saveTempo(f.wiki,'S','I','Samba',{ratio:95/90,bpm:95,unit:.25});
 assert.equal(effective(f),'1/4=95');assert.equal(f.q('Samba'),'1/4=72');
});
test('every way of writing a tempo survives a change',async()=>{
 const {tempo}=await fixture(),w=(q,c)=>tempo.header(tempo.write(`X:1\n${q}K:C\nC4|[Q:1/4=60]C4|\n`,c)),c={ratio:1.5,bpm:120,unit:.25};
 assert.equal(w('Q:1/4=80\n',c),'1/4=120');assert.equal(w('Q:"Swing" 1/4=80\n',c),'"Swing" 1/4=120');assert.equal(w('Q:3/8=80\n',c),'3/8=120');assert.equal(w('Q:80\n',c),'120');
 assert.equal(w('Q:"Allegro"\n',c),'"Allegro" 1/4=120');assert.equal(w('',c),'1/4=120');
 const out=tempo.write('X:1\nQ:1/4=80\nK:C\nC4|[Q:1/4=60]C4|\n',c);assert.match(out,/\[Q:1\/4=90\]/);assert.ok(tempo.sameMusic('X:1\nQ:1/4=80\nK:C\nC4|[Q:1/4=60]C4|\n',out));assert.ok(!tempo.sameMusic(out,out.replace('C4','D4')));
});
