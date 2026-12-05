import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const widget={};
runInNewContext(readFileSync(new URL('../plugins/musescore-import/src/widget.js',import.meta.url),'utf8'),{
 exports:widget,$tw:{wiki:{getTiddlerText:()=>'$:/languages/da-DK'}},require:()=>({widget:class {}})
});
const build=widget['huwiki-ms-import'].prototype.createAbcFields;
test('only a swung 4/4 import containing rhythm-section time slashes and harmony enables score swing',()=>{
 const raw='X:1\nM:4/4\nL:1/4\nV:1 name="Bass"\nK:C\nV:1\n"C7"!style=rhythm!z4|';
 function imported({swing=66,program=32,play=false,abc=raw,start=1,end=1}={}){
  const pulse={kind:'note',notes:[{head:'slash',play}]};
  const model={format:'mscx',name:'synthetic.mscz',swing,staves:[{name:'Bass',program,voices:[{id:'b',index:0}],measures:[{voices:[[pulse]]},{voices:[[]]}]}]};
  return build(model,{selected:['b'],start,end},abc)['abc-accompaniment'];
 }
 assert.deepEqual(JSON.parse(imported()),{enabled:true,style:'score-swing'});
 for(const opts of [{swing:50},{program:56},{play:true},{abc:raw.replace('"C7"','')},{abc:raw.replace('4/4','3/4')},{abc:raw.replace('!style=rhythm!z4','z4')},{start:2,end:2}])assert.equal(imported(opts),undefined);
});
