import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {svgDocument} from './helpers/svg-test-dom.mjs';
const code=name=>readFileSync(new URL('../plugins/abc/src/'+name,import.meta.url),'utf8');
const G={};runInNewContext(code('staff-groups.js'),{exports:G});
const source='X:1\nT:Grouping fixture\n%%score [1 | 2] [{3 | 4} (5 6)]\nV:1 name="Trumpet 1"\nV:2 name="Trumpet 2"\nV:3 name="Piano right"\nV:4 name="Piano left" clef=bass\nV:5 name="Drums"\nV:6\nM:4/4\nL:1/4\nK:C\nV:1\nCDEF|GABc|\nV:2\nEFGA|Bcde|\nV:3\n[CEG]4|[DFA]4|\nV:4\nC,4|D,4|\nV:5\nC4|D4|\nV:6\nE4|F4|';
const plugin=JSON.parse(readFileSync(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8')),module={exports:{}};
runInNewContext(JSON.parse(plugin.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text,{module,exports:module.exports});const ABC=module.exports;
const clean=value=>JSON.stringify(value,(key,value)=>['startChar','endChar'].includes(key)?undefined:value);
test('piano staves and overlaid percussion stay intact while groups and joins change',()=>{
 const model=G.parse(source);assert.deepEqual(Array.from(model.units,u=>u.id),['1','2','3','5']);
 const settings=G.initial(model);settings.assignments['1']='A';settings.assignments['2']='A';settings.groups.A={bracket:false,barlines:true};
 settings.assignments['3']='2';settings.assignments['5']='2';settings.groups['2']={bracket:true,barlines:false};settings.order=['A','2'];
 const result=G.apply(source,settings);assert.match(result,/%%score 1 \| 2 \[\{3 \|4\} \(5 6\)\]/);
 const staff=ABC.parseOnly(result)[0].lines.find(line=>line.staff).staff;
 assert.deepEqual(Array.from(staff,s=>s.connectBarLines),['start','end','start','end',undefined]);assert.equal(staff[4].voices.length,2);
 assert.equal(clean(ABC.parseOnly(source)[0].setUpAudio({chordsOff:true})),clean(ABC.parseOnly(result)[0].setUpAudio({chordsOff:true})));
 assert.equal(result.replace(/^%%score .*$/m,''),source.replace(/^%%score .*$/m,''));
});
test('source defaults, absent settings, subset views and nonadjacent groups are predictable',()=>{
 const model=G.parse(source),settings=G.initial(model);assert.equal(G.apply(source,null),source);
 const defaults=G.apply(source,settings);assert.equal(clean(ABC.parseOnly(defaults)[0].setUpAudio({chordsOff:true})),clean(ABC.parseOnly(source)[0].setUpAudio({chordsOff:true})));
 settings.assignments['1']='1';settings.assignments['2']='1';settings.groups['1']={bracket:true,barlines:true};
 const subset='X:1\n%%score 2\nV:2 name="Trumpet 2"\nK:C\nV:2\nC4|';assert.match(G.apply(subset,settings),/%%score 2\n/);
 settings.assignments['1']='A';settings.assignments['2']='B';settings.assignments['3']='A';settings.groups.A={bracket:true,barlines:true};
 settings.order=['A','B'];assert.match(G.apply(source,settings),/%%score \[1 \| \{3 \|4\}\] 2/,'members are gathered even when initially nonadjacent');
});
test('group controls save a separate field and restore the original grouping',()=>{
 const doc=svgDocument(),host=doc.createElement('div'),fields={title:'Tune','abc-source':source},wiki={getTiddler:()=>({fields}),getTiddlerText:()=> '$:/languages/da-DK',setText:(_title,key,_index,value)=>{fields[key]=value;}};
 doc.body.appendChild(host);G.mount(host,{wiki,title:'Tune'});
 const rows=()=>host.querySelectorAll('.huwabc-staff-group-row');assert.equal(rows().length,2);
 const row=rows()[0];row.querySelector('input[type=text]').value='Blæsere';
 const flags=row.querySelectorAll('.huwabc-group-policy input');assert.equal(flags.length,2);flags[0].checked=false;flags[1].checked=false;
 assert.equal(row.querySelectorAll('.huwabc-group-instruments input').length,4,'each dropdown offers every instrument unit');
 const plus=host.querySelectorAll('button').find(n=>n.textContent==='+ Tilføj gruppe');plus.click();assert.equal(rows().length,3);
 const added=rows()[2];added.querySelector('input[type=text]').value='Solo';const instrument=added.querySelectorAll('.huwabc-group-instruments input')[0];instrument.checked=true;instrument.dispatch('change');
 assert.equal(row.querySelectorAll('.huwabc-group-instruments input')[0].checked,false,'moving an instrument removes it from the previous group');
 host.querySelectorAll('button').find(n=>n.textContent==='Gem gruppering').click();
 assert.equal(fields['abc-source'],source);assert.equal(JSON.parse(fields[G.FIELD]).assignments['1'],'Solo');
 assert.deepEqual(JSON.parse(fields[G.FIELD]).groups['Blæsere'],{bracket:false,barlines:false});
 added.querySelector('button').click();assert.equal(rows().length,2);
 host.querySelectorAll('button').find(n=>n.textContent==='Gem gruppering').click();assert.equal(JSON.parse(fields[G.FIELD]).assignments['1'],'');
 host.querySelectorAll('button').find(n=>n.textContent==='Brug kildens gruppering').click();assert.equal(fields[G.FIELD],undefined);assert.equal(rows()[0].querySelector('input[type=text]').value,'Gruppe 1');
});
test('layout-only grouping changes invalidate the score without changing source or audio',()=>{
 const policy={};runInNewContext(code('refresh-policy.js'),{exports:policy,require:()=>({read:()=>({}),liveConfigChange:()=>true})});
 const plan=policy.plan({'abc-source':source},{'abc-source':source,'abc-staff-groups':JSON.stringify(G.initial(G.parse(source)))});
 assert.equal(plan.score,true);assert.equal(plan.source,false);assert.equal(plan.audio,false);
});

test('voice settings and bass follow their voice IDs after changing group order',()=>{
 const config={voiceSettings:{0:{volume:0.2},1:{mute:true},4:{program:33}},bassSource:'voice:4'};
 const mapped=JSON.parse(JSON.stringify(G.remap(config,['1','2','3','4','5','6'],['3','4','1','2','5','6'])));
 assert.deepEqual(mapped.voiceSettings,{'2':{volume:0.2},'3':{mute:true},'4':{program:33}});assert.equal(mapped.bassSource,'voice:4');
 assert.equal(G.remap(config,['1','2','3','4','5','6'],['1','2']).bassSource,'none');
});

test('an instrument named once labels its whole grand staff or drum kit',()=>{
 const grouped='X:1\n%%score {1 | 2} (3 4) (5 6)\nV:1 name="Piano"\nV:2\nV:3 name="Drums"\nV:4\nV:5\nV:6\nK:C\n';
 const units=G.parse(grouped).units;
 assert.deepEqual(Array.from(units,u=>u.label),['Piano','Drums','5 + 6']);
 assert.deepEqual(Array.from(units[0].voices),['1','2']);
});
