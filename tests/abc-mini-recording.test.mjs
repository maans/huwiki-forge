import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const tap={};
runInNewContext(await readFile(new URL('../plugins/abc/src/recording-tap.js',import.meta.url),'utf8'),{exports:tap});
const module={};
runInNewContext(await readFile(new URL('../plugins/abc/src/mini-recording.js',import.meta.url),'utf8'),{exports:module,require:id=>id.endsWith('/recording-tap.js')?tap:null});

test('recording metadata uses the exact score, not a YouTube video or arbitrary URL',()=>{
 const wiki={getTiddler:title=>({fields:{title,'repertoire-audio':'./media/ring-them-bells.mp3',
  'repertoire-audio-sync':'[{"time":0,"measure":1},{"time":15,"measure":6}]',
  'repertoire-audio-lyrics':'[{"start":0,"end":6,"text":"First phrase"},{"start":8,"end":14,"text":"Second phrase"}]'}})};
 const value=module.recording(wiki,'Ring Them Bells');
 assert.equal(value.src,'./media/ring-them-bells.mp3');
 assert.equal(value.sync.length,2);
 assert.equal(value.lyrics[0].text,'First phrase');
 const invalid={getTiddler:()=>({fields:{title:'X','repertoire-audio':'javascript:alert(1)'}})};
 assert.equal(module.recording(invalid,'X').src,'');
});

test('real-audio timeline interpolates only between explicit increasing bar anchors',()=>{
 const points=module.cues('[{"time":12,"measure":5},{"time":0,"measure":1},{"time":20,"measure":9}]');
 assert.equal(module.measureAtTime(points,-1),null);
 assert.equal(module.measureAtTime(points,0),1);
 assert.equal(module.measureAtTime(points,6),3);
 assert.equal(module.measureAtTime(points,16),7);
 assert.equal(module.measureAtTime(points,21),null);
 assert.equal(module.timeAtMeasure(points,3,7),6);
 assert.equal(module.timeAtMeasure(points,8,7),18);
});

test('repeats and voltas may visit the same measure more than once without assuming monotonic audio',()=>{
 const marks=module.cues(JSON.stringify([
  {time:0,measure:1},{time:12,measure:5},
  {time:14,measure:1},{time:26,measure:5},
  {time:28,measure:9},{time:36,measure:12}
 ]));
 assert.equal(module.measureAtTime(marks,13),null,'backward jump is not interpolated');
 assert.equal(module.measureAtTime(marks,15),1);
 assert.equal(module.measureAtTime(marks,16),1);
 assert.equal(module.measureAtTime(marks,20),3);
 assert.equal(module.timeAtMeasure(marks,3,4),6,'first pass');
 assert.equal(module.timeAtMeasure(marks,3,18),20,'second pass');
 assert.equal(module.timeAtMeasure(marks,99,18),null);
});

test('a lone or uncertain lyric timestamp never produces invented bar-following data',()=>{
 const mark=module.cues('[{"time":45,"measure":8}]');
 assert.equal(module.measureAtTime(mark,47),null);
 assert.equal(module.measureAtTime(mark,45),8);
 assert.equal(module.timeAtMeasure(mark,8,46),45);
 assert.equal(module.timeAtMeasure(mark,9,46),null);
 assert.deepEqual(Array.from(module.cues('garbled')),[]);
});

test('played visits interpolate through a repeated section and the second ending',()=>{
 const order=[1,2,3,4,1,2,3,5,6];
 const points=module.cues(JSON.stringify([
  {time:0,measure:1,visit:0},
  {time:16,measure:1,visit:4},
  {time:28,measure:5,visit:7},
  {time:32,measure:6,visit:8}
 ]));
 assert.equal(module.measureAtTime(points,8,order),3);
 assert.equal(module.measureAtTime(points,18,order),1);
 assert.equal(module.measureAtTime(points,24,order),3);
 assert.equal(module.timeAtMeasure(points,3,24,order),24);
 assert.equal(module.timeAtMeasure(points,3,8,order),8);
 assert.equal(module.measureAtTime(points,33,order),null);
});
