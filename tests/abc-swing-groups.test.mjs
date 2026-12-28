import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {patchSwing} from '../scripts/abcjs-swing-patch.mjs';

const plugin=JSON.parse(readFileSync(new URL('../plugins/abc/dist/plugin.json',import.meta.url)));
const moduleText=name=>JSON.parse(plugin.text).tiddlers['$:/plugins/huwiki/abc/'+name].text;
const vendor=moduleText('vendor/abcjs.js'), reserve=moduleText('reserve-mixer.js');
assert.equal(patchSwing(vendor),vendor);
const start=vendor.indexOf('!function(e,t,r,n){',vendor.indexOf('if(e.options.swing)'));
const swing=Function('return '+vendor.slice(start+1,vendor.indexOf('(h,e.options.swing,e.meterFraction,d)',start)))();
const grouped=Function('Sequence',reserve.slice(reserve.indexOf('function groupedNotes'),reserve.indexOf('function alignSwingExpression'))+';return groupedNotes')({notesFromSequence:s=>s.tracks.flat()});
for(const den of [4,8])for(const pickup of [0,.125])for(const pct of [50,62,66,75]){
  test('Simultaneous attacks, subdivisions and releases '+[den,pickup,pct],()=>{
    const h=.5/den,delay=h*(pct/50-1);
    for(const times of [[0,0,1,1,1,2],[0,.5,1,1,2],[0,1,1.5,2],[0,2/3,4/3,2]]){
      const notes=times.map((x,pitch)=>({start:pickup+x*h,end:pickup+(x+1)*h,trackIndex:0,pitch}));
      const backup=grouped({sequence:{tracks:[structuredClone(notes)]},secondsPerWhole:1,meterDen:den,pickup,swing:pct});
      swing([notes],pct,{den},pickup);
      assert.deepEqual(notes,backup);
      notes.forEach((v,k)=>{
        const x=times[k],d=times.length===6?delay:0;
        assert(Math.abs(v.start-(pickup+x*h+(x===1?d:0)))<1e-7);
        assert(Math.abs(v.end-(pickup+(x+1)*h+(x===0?d:0)))<1e-7);
      });
    }
  });
}
