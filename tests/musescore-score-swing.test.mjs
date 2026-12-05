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
test('section levels follow selected voice order and retain source mixer trims without muting accompaniment',()=>{
 const programs=[65,56,57,32,0,128],trim=[0,0,4,0,4,0];
 const staves=programs.map((program,i)=>({name:String(i),program,volumeDb:trim[i],percussion:program===128,voices:[{id:String(i)}],measures:[]}));
 const chart='X:1\nM:4/4\nK:C\nC4|';
 const mix=selected=>JSON.parse(build({format:'mscx',name:'band.mscz',staves},{selected,start:1,end:1},chart)['abc-accompaniment']||'{}');
 assert.deepEqual(Object.values(mix(['3','1','0','5','2','4']).voiceSettings).map(v=>v.volume),[78,54,68,52,86,70]);
 assert.equal(mix(['0']).voiceSettings,undefined);
 assert.equal(mix(['0','1','2','3','4','5']).enabled,undefined);
 assert.deepEqual(mix(['0','4']).voiceSettings,{'0':{volume:63},'1':{volume:100}});
});
