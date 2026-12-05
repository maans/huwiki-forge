import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function fixture(store = new Map()) {
  const window = {location:{pathname:'/wiki/bjarke/'},localStorage:{
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)
  }};
  const modules = {};
  for (const name of ['staff-groups','mixer-visibility','print-selection']) {
    const id='$:/plugins/huwiki/abc/'+name+'.js';
    const code=readFileSync(new URL('../plugins/abc/src/'+name+'.js',import.meta.url),'utf8');
    modules[id]={};
    runInNewContext(code,{window,exports:modules[id],require:key=>modules[key]});
  }
  const fields={'abc-source':'X:1\n%%score [A B] {P Q}\nK:C\nV:A\nC|\nV:B\nD|\nV:P\nE|\nV:Q\nF|'};
  const wiki={getTiddler:()=>({fields})};
  const state={voiceIds:['A','B'],baseVoiceIds:['A','B','P','Q'],scoreMode:'written',modes:{'group:Saxer':'solo'}};
  return {window,wiki,fields,api:modules['$:/plugins/huwiki/abc/print-selection.js'],state};
}

test('closed scores survive a reload, isolated by wiki path and score title',()=>{
  const store=new Map(), f=fixture(store);
  f.api.save(f.wiki,'Song',f.state);
  const reopened=fixture(store);
  reopened.window.location.pathname='/wiki/bjarke/index.html';
  assert.equal(reopened.api.read(reopened.wiki,'Song').scoreMode,'written');
  assert.equal(reopened.api.read(reopened.wiki,'Other'),null);
  reopened.window.location.pathname='/wiki/birdland/';
  assert.equal(reopened.api.read(reopened.wiki,'Song'),null);
  f.api.save(f.wiki,'Song',null);
  assert.equal(f.api.read(f.wiki,'Song'),null);
});

test('chapter selection uses current group membership and keeps both piano staves',()=>{
  const {api,wiki,fields,state}=fixture();
  const grouping={version:1,groups:{Saxer:{bracket:true}},assignments:{A:'Saxer',B:'',P:'Saxer'},order:['Saxer']};
  fields['abc-staff-groups']=JSON.stringify(grouping);
  api.save(wiki,'Song',state);
  assert.deepEqual([...api.resolve(wiki,'Song').voiceIds],['A','P','Q']);
  api.save(wiki,'Song',{voiceIds:[],modes:{},scoreMode:'concert'});
  assert.deepEqual([...api.resolve(wiki,'Song').voiceIds],[]);
  api.save(wiki,'Song',{voiceIds:['removed'],modes:{},scoreMode:'concert'});
  assert.equal(api.resolve(wiki,'Song'),null);
});

test('blocked browser storage retains last selection and reset for the open wiki',()=>{
  const {api,wiki,window,state}=fixture();
  window.localStorage={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}};
  api.save(wiki,'Song',state);
  assert.deepEqual([...api.read(wiki,'Song').voiceIds],['A','B']);
  api.save(wiki,'Song',null);
  assert.equal(api.read(wiki,'Song'),null);
});
