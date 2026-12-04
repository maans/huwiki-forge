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
 settings.assignments['3']='2';settings.assignments['5']='2';settings.groups['2']={bracket:true,barlines:false};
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
 assert.match(G.apply(source,settings),/%%score 1 2 \{3 \|4\}/,'nonadjacent units never move or connect across another group');
});
test('group controls save a separate field and restore the original grouping',()=>{
 const doc=svgDocument(),host=doc.createElement('div'),fields={title:'Tune','abc-source':source},wiki={getTiddler:()=>({fields}),getTiddlerText:()=> '$:/languages/da-DK',setText:(_title,key,_index,value)=>{fields[key]=value;}};
 doc.body.appendChild(host);G.mount(host,{wiki,title:'Tune'});
 const inputs=host.querySelectorAll('input'),groups=inputs.filter(n=>n.type==='text');assert.equal(groups.length,4);
 groups[0].value='Blæsere';groups[0].dispatch('change');groups[1].value='Blæsere';groups[1].dispatch('change');
 const checks=inputs.filter(n=>n.type==='checkbox');checks[0].checked=false;checks[0].dispatch('change');checks[1].checked=false;checks[1].dispatch('change');
 assert.equal(checks[2].checked,false);assert.equal(checks[3].checked,false,'both switches apply to the entire named group');
 host.querySelectorAll('button').find(n=>n.textContent==='Gem gruppering').click();
 assert.equal(fields['abc-source'],source);assert.equal(JSON.parse(fields[G.FIELD]).assignments['1'],'Blæsere');
 assert.deepEqual(JSON.parse(fields[G.FIELD]).groups['Blæsere'],{bracket:false,barlines:false});
 host.querySelectorAll('button').find(n=>n.textContent==='Brug kildens gruppering').click();assert.equal(fields[G.FIELD],undefined);assert.equal(groups[0].value,'Gruppe 1');
});
test('layout-only grouping changes invalidate the score without changing source or audio',()=>{
 const policy={};runInNewContext(code('refresh-policy.js'),{exports:policy,require:()=>({read:()=>({}),liveConfigChange:()=>true})});
 const plan=policy.plan({'abc-source':source},{'abc-source':source,'abc-staff-groups':JSON.stringify(G.initial(G.parse(source)))});
 assert.equal(plan.score,true);assert.equal(plan.source,false);assert.equal(plan.audio,false);
});
