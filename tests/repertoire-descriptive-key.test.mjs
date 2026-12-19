import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const live={};
runInNewContext(readFileSync(new URL('../plugins/repertoire/src/live-score.js',import.meta.url),'utf8'),{exports:live,require:()=>{throw Error('Unexpected transposition');}});
const source='X:1\nT:Modal tune\nM:4/4\nL:1/8\nQ:1/4=110\nK:F\n"A7b9"A^c Bd ^GB A2 |\n';
test('descriptive slash-separated set keys preserve the original score and sounding pitches',()=>{
 for(const key of ['Dm / iberisk A','Dm/Iberisk A','Dm / A']){
  const result=live.apply(null,source,{key});
  assert.equal(result.source,source);
  assert.equal(result.transposed,false);
  assert.equal(result.keyChanged,false);
 }
});
test('descriptive keys still permit tempo changes, and invalid explicit modulations are rejected',()=>{
 const result=live.apply(null,source,{key:'Dm / iberisk A',tempo:'1/4=115'});
 assert.equal(result.source,source.replace('Q:1/4=110','Q:1/4=115'));
 assert.equal(result.tempoChanged,true);
 assert.throws(()=>live.apply(null,source,{key:'Dm + nonsense'}),/Toneartsforløbet/);
 assert.throws(()=>live.apply(null,source,{key:'nonsense'}),/Tonearten/);
});
test('relative-major to minor conversion still changes the ABC key header without shifting notes',()=>{
 const result=live.apply(null,source,{key:'Dm'});
 assert.equal(result.source,source.replace('K:F','K:Dm'));
 assert.equal(result.transposed,false);
});
