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


test('T/Y audio playhead follows four beats and the exact repeat visit',()=>{
 const order=[1,2,3,1,2,4],marks=module.cues(JSON.stringify([
  {time:0,measure:1,visit:0,beat:1},
  {time:.5,measure:1,visit:0,beat:2},
  {time:1,measure:1,visit:0,beat:3},
  {time:1.5,measure:1,visit:0,beat:4},
  {time:2,measure:2,visit:1,beat:1},
  {time:4,measure:3,visit:2,beat:1},
  {time:6,measure:1,visit:3,beat:1},
  {time:8,measure:2,visit:4,beat:1}
 ]));
 const cases=[[.1,1,1,0],[.75,1,2,0],[1.25,1,3,0],[1.75,1,4,0],
  [3,2,3,1],[6.5,1,2,3]];
 cases.forEach(([time,measure,beat,visit])=>{
  const c=module.cursorAtTime(marks,time,order,4,false);
  assert.equal(c.measure,measure);assert.equal(c.beat,beat);assert.equal(c.visit,visit);
 });
 assert.equal(module.cursorAtTime(marks,6.5,order,4,false).occurrence,2);
 assert.equal(module.timeAtMeasure(marks,1,6.4,order),6,'seeks second occurrence on T rather than Y');
});

test('real-time beat cursor projects at measured tempo, but not indefinitely into silence',()=>{
 const order=[1,2,3,1,2,4],marks=module.cues(JSON.stringify([
  {time:0,measure:1,visit:0,beat:1},
  {time:.5,measure:1,visit:0,beat:2},
  {time:1,measure:1,visit:0,beat:3}
 ]));
 const live=module.cursorAtTime(marks,1.8,order,4,true);
 assert.equal(live.measure,1);assert.equal(live.beat,4);
 assert.equal(live.estimated,true);
 assert.equal(live.tempo,120);
 assert.equal(module.cursorAtTime(marks,10,order,4,true),null);
 assert.equal(module.cursorAtTime(marks,10,order,4,false),null);
});

test('time seeking ignores offbeat markers at the same chord',()=>{
 const marks=module.cues(JSON.stringify([
  {time:5,measure:1,visit:0,beat:1},
  {time:5.5,measure:1,visit:0,beat:2},
  {time:6,measure:1,visit:0,beat:3},
  {time:7,measure:2,visit:1,beat:1}
 ]));
 assert.equal(module.timeAtMeasure(marks,1,5.6,[1,2]),5);
});


test('irregular T/Y beat intervals remain independently timed in an instrumental and rubato phrase',()=>{
 const order=[27,28,29],marks=module.cues(JSON.stringify([
  {time:0,measure:27,visit:0,beat:1},
  {time:.32,measure:27,visit:0,beat:2},
  {time:1.04,measure:27,visit:0,beat:3},
  {time:1.37,measure:27,visit:0,beat:4},
  {time:2.55,measure:28,visit:1,beat:1},
  {time:3.2,measure:28,visit:1,beat:2},
  {time:5.7,measure:28,visit:1,beat:3}, // held beat in rubato
  {time:6.05,measure:28,visit:1,beat:4},
  {time:8.1,measure:29,visit:2,beat:1}
 ]));
 const cases=[
  {t:.15,bar:27,beat:1,bpm:188},
  {t:.6,bar:27,beat:2,bpm:83},
  {t:1.2,bar:27,beat:3,bpm:182},
  {t:3.5,bar:28,beat:2,bpm:24},
  {t:5.8,bar:28,beat:3,bpm:171},
  {t:7,bar:28,beat:4,bpm:29},
  {t:8.1,bar:29,beat:1}
 ];
 for(const item of cases){
  const pos=module.cursorAtTime(marks,item.t,order,4,false);
  assert.equal(pos?.measure,item.bar);
  assert.equal(pos?.beat,item.beat);
  if(item.bpm!==undefined)assert.equal(pos.tempo,item.bpm);
 }
 assert.equal(module.cursorAtTime(marks,2.1,order,4,false).measure,27,
  'a long beat does not cause the cursor to skip ahead');
 assert.equal(module.cursorAtTime(marks,3.8,order,4,false).beat,2,
  'tempo must remain slow during a rubato-held beat');
});
