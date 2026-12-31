import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const N={};new Function('exports','require',readFileSync(new URL('../plugins/abc/src/notation.js',import.meta.url),'utf8'))(N,()=>({}));
test('the clef can always be 8va bassa, and back again, without touching the notes',()=>{
 const a='X:1\nT:Bas\nK:G\nG,,2 B,,2|\n';assert.deepEqual(N.clefs(a),[{id:'',name:'',clef:'treble'}]);
 const b=N.setClef(a,'','bass-8');assert.equal(b,'X:1\nT:Bas\nK:G clef=bass-8 octave=1\nG,,2 B,,2|\n');assert.equal(N.clefs(b)[0].clef,'bass-8');
 assert.equal(N.setClef(b,'','bass'),'X:1\nT:Bas\nK:G clef=bass\nG,,2 B,,2|\n');assert.equal(N.setClef(b,'','treble-8'),'X:1\nT:Bas\nK:G clef=treble-8 octave=1\nG,,2 B,,2|\n');
 assert.equal(N.setClef('K:G bass\nG|','','bass-8'),'K:G clef=bass-8 octave=1\nG|');
 // Written at sounding pitch plus an octave already: ordinary clef, one octave down.
 assert.equal(N.setClef('K:G clef=bass-8\nG|','','bass'),'K:G clef=bass octave=-1\nG|');
});
test('each voice has its own clef',()=>{
 const a='X:1\nV:1 name="Sang" clef=treble\nV:2 name="Bas" clef=bass\nK:C\n[V:1] c4|\n[V:2] C,4|\n';
 assert.deepEqual(N.clefs(a).map(v=>[v.id,v.name,v.clef]),[['1','Sang','treble'],['2','Bas','bass']]);
 assert.match(N.setClef(a,'2','bass-8'),/V:1 name="Sang" clef=treble\nV:2 name="Bas" clef=bass-8 octave=1\nK:C\n/);
});
