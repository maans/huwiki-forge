import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {execFileSync} from 'node:child_process';
const source=await readFile(new URL('../plugins/abc/src/repertoire-catalog.js',import.meta.url),'utf8');
function module(fetch=()=>{throw Error('No network expected');}){const exports={};runInNewContext(source,{exports,URL,fetch,AbortSignal});return exports;}
const abc='X:1\nT:Čik Čik\nC:Composer\nM:9/8\nK:Dm\nD2 E2|';
const rows=[{title:'Čik Čik','repertoire-kind':'piece','repertoire-leadsheet-source':'Lead','repertoire-guitar-pdf':'pdf/cik.pdf'},
 {title:'Lead','abc-source':abc,'repertoire-work-title':'Čik Čik','repertoire-abc-label':'Leadsheet (ABC)','source-url':'https://original.test/score',text:'Do not export arbitrary wiki text'},
 {title:'Čik Čik · Guitar','abc-source':abc.replace('D2 E2','"Dm"x4'),'repertoire-work-title':'Čik Čik','repertoire-sheet-format':'chords'},
 {title:'Only PDF','repertoire-kind':'piece','repertoire-pdf':'pdf/only.pdf'},
 {title:'$:/hidden','abc-source':abc},{title:'Draft','draft.of':'Lead','abc-source':abc}];
test('all originals and variants are grouped, with leadsheet ABC first and explicit PDF roles',()=>{
 const c=module(),index=c.merge([c.fromRows(rows,{name:'Birdland',url:'https://example.test/wiki/'})]);
 assert.equal(index.entries.length,2);const tune=c.filter(index,'cik')[0];
 assert.equal(tune.title,'Čik Čik');assert.equal(tune.variants[0].role,'leadsheet');
 assert.equal(tune.variants[1].role,'chord-stabs');assert.equal(tune.variants[2].role,'guitar');
 assert.equal(tune.variants[2].url,'https://example.test/wiki/pdf/cik.pdf');
 assert.equal(tune.variants[0].originalURL,'https://original.test/score');assert.equal(tune.variants[0].fields.text,'<$huwiki-abc/>');
 assert.equal(c.filter(index,'composer dm','leadsheet').length,1);assert.equal(c.filter(index,'','pdf').length,2);assert.equal(c.filter(index,'','abc').length,1);
 assert.equal(c.filter(index,'birdland').length,2);
});
test('identical ABC from several wikis is shared, and a local copy opens without downloading it again',async()=>{
 const c=module(),remote=c.fromRows(rows,{name:'Birdland',url:'https://example.test/wiki/'});
 const lead=remote.entries.find(e=>e.title==='Čik Čik').variants.find(v=>v.role==='leadsheet');delete lead.fields;lead.abcPath='abc/'+('a'.repeat(64))+'.json';
 const combined=c.merge([remote,c.fromRows(rows,{name:'Denne wiki'})]),entry=c.filter(combined,'cik')[0];
 assert.equal(entry.variants.length,3);assert.equal(entry.collections.length,2);
 assert.equal((await c.load(entry.variants[0]))['abc-source'],abc);assert.match(entry.variants[0].sourceURL,/example.test/);
});
test('shared index is metadata only and only the chosen ABC file is fetched',async()=>{
 const paths=[],c=module(async url=>{paths.push(url);return {ok:true,json:async()=>url.endsWith('index.json')?{schemaVersion:1,entries:[]}:{'abc-source':abc}};});
 await c.index({allTitles:()=>[]});assert.equal(paths.length,1);assert.match(paths[0],/catalog\/repertoire\/index.json$/);
 const fields=await c.load({abcPath:'abc/'+('a'.repeat(64))+'.json'});assert.equal(paths.length,2);assert.equal(fields['abc-source'],abc);
 await assert.rejects(c.load({abcPath:'https://evil.test/file.json'}),/Ugyldig/);assert.equal(paths.length,2);
});
test('offline search keeps local ABC available and never writes to the wiki',async()=>{
 const c=module(),map=new Map(rows.map(r=>[r.title,{fields:r}]));
 const index=await c.index({allTitles:()=>[...map.keys()],getTiddler:t=>map.get(t),addTiddler(){throw Error('Must not save during search');}});
 assert.match(index.warning,/fælles bibliotek/);assert.equal(c.filter(index,'cik').length,1);
});
test('catalogue builder extracts published stores, preserves originals and emits separate ABC files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'repertoire-catalogue-'));
 try{
  await mkdir(join(dir,'wiki/birdland'),{recursive:true});
  const html='<script class="tiddlywiki-tiddler-store" type="application/json">'+JSON.stringify(rows)+'</script>';
  const file=join(dir,'wiki/birdland/index.html');await writeFile(file,html);
  execFileSync(process.execPath,[new URL('../scripts/build-repertoire-catalogue.mjs',import.meta.url).pathname,'--source',dir,'--output',join(dir,'catalog/repertoire')]);
  const index=JSON.parse(await readFile(join(dir,'catalog/repertoire/index.json'),'utf8'));
  assert.equal(index.entries.length,2);assert.equal(index.sources.length,1);assert.equal(await readFile(file,'utf8'),html);
  assert.equal(JSON.stringify(index).includes('abc-source'),false);assert.equal((await readdir(join(dir,'catalog/repertoire/abc'))).length,2);
  for(const v of index.entries.flatMap(e=>e.variants).filter(v=>v.format==='abc')){assert.match(v.abcPath,/^abc\/[a-f0-9]{64}\.json$/);assert.ok(JSON.parse(await readFile(join(dir,'catalog/repertoire',v.abcPath),'utf8'))['abc-source']);}
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('linked and standalone imported full scores share one work across wikis alongside existing editions',()=>{
 const c=module(),chart={title:'Čik Čik - Partitur','abc-source':abc+'\nV:bass\nD,2|','huwiki-import-staves':'1:0,2:0','abc-accompaniment':'{"enabled":true,"style":"score-swing"}'};
 const linked=[{...rows[0],'repertoire-score-source':chart.title},...rows.slice(1),{...chart,'repertoire-work-title':'Čik Čik'}];
 const index=c.merge([c.fromRows([chart]),c.fromRows(linked,{url:'https://example.test/wiki/'})]),entry=c.filter(index,'partitur')[0];
 assert.equal(index.entries.length,2);assert.equal(entry.title,'Čik Čik');
 assert.deepEqual(Array.from(entry.variants,v=>v.role),['full-score','leadsheet','chord-stabs','guitar']);
 assert.equal(entry.variants[0].format,'abc');assert.equal(entry.variants[0].label,'Partitur (ABC)');
 assert.equal(entry.variants[0].fields['abc-accompaniment'],chart['abc-accompaniment']);
});
test('a native ensemble downloads with its complete notation, model and edits in one portable file',async()=>{
 const chart={title:'Native','abc-source':abc,'abc-ensemble-data':'Model','abc-ensemble-edits':'Edits'};
 const rows=[chart,{title:'Model',text:'{"profile":"test"}'},{title:'Edits',text:'{"notes":[]}' }],c=module();
 const [v]=c.fromRows(rows).entries[0].variants;
 assert.equal(v.role,'full-score');assert.equal(v.fields['abc-source'],abc);
 assert.equal(v.fields['abc-ensemble-data'],undefined);assert.equal(v.fields['abc-ensemble-edits'],undefined);
 const remote=module(async()=>({ok:true,json:async()=>v.fields})),saved=await remote.load({abcPath:'abc/'+('a'.repeat(64))+'.json'});
 assert.equal(saved['abc-ensemble-data'],'inline');assert.equal(saved['abc-ensemble-data-inline'],rows[1].text);
 assert.equal(saved['abc-ensemble-initial-edits'],rows[2].text);
 const republished=c.fromRows([{...saved,title:'Copy'}]).entries[0].variants[0];
 assert.equal(republished.fields['abc-ensemble-data-inline'],rows[1].text);
 const old=await c.load({fields:chart});assert.equal(old['abc-source'],abc);assert.equal(old['abc-ensemble-data'],undefined);
});
test('ensemble downloads render concert ABC in older readers and retain the exact written source for native editing',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'repertoire-ensemble-'));
 try{
  const part={id:'TP1',name:'Bb Trumpet',section:'trumpets',clef:'treble',key:'D',shift:-2,program:56,measures:Array.from({length:68},(_,i)=>({number:i+1,chords:[],events:[{kind:'note',beat:0,duration:4,midi:60,step:'D',octave:4,alter:0,annotations:[],effects:[]}]}))};
  const model={title:'Demo score',profile:'san-francisco-68-v1',parts:[part],rehearsals:{}},engine={};
  runInNewContext(await readFile(new URL('../plugins/abc/src/ensemble-engine.js',import.meta.url),'utf8'),{exports:engine});
  const written=engine.generate(model,{mode:'written'});
  const rows=[{title:model.title,'abc-source':written,'abc-ensemble-data':'Model'},{title:'Model',text:JSON.stringify(model)}];
  await mkdir(join(dir,'wiki/birdland'),{recursive:true});
  await writeFile(join(dir,'wiki/birdland/index.html'),'<script class="tiddlywiki-tiddler-store">'+JSON.stringify(rows)+'</script>');
  execFileSync(process.execPath,[new URL('../scripts/build-repertoire-catalogue.mjs',import.meta.url).pathname,'--source',dir,'--output',join(dir,'catalog')]);
  const index=JSON.parse(await readFile(join(dir,'catalog/index.json'),'utf8')),variant=index.entries[0].variants[0];
  const payload=JSON.parse(await readFile(join(dir,'catalog',variant.abcPath),'utf8'));
  assert.equal(payload['abc-source'],engine.generate(model,{mode:'concert'}));
  assert.equal(payload['abc-ensemble-data-inline'],undefined);assert.equal(payload['abc-ensemble-catalog-model'],JSON.stringify(model));
  assert.notEqual(payload['abc-source'],written);assert.equal(payload['abc-ensemble-written-source'],written);
  const saved=await module(async()=>({ok:true,json:async()=>payload})).load(variant);
  assert.equal(saved['abc-source'],written);assert.equal(saved['abc-ensemble-written-source'],undefined);
  assert.equal(saved['abc-ensemble-data'],'inline');assert.equal(saved['abc-ensemble-data-inline'],JSON.stringify(model));
 }finally{await rm(dir,{recursive:true,force:true});}
});
