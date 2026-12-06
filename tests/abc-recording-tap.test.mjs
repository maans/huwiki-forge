import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const engine={};
runInNewContext(await readFile(new URL('../plugins/abc/src/recording-tap.js',import.meta.url),'utf8'),{exports:engine});

test('one bar tap advances in performance order through repeats and second ending',()=>{
 const t=engine.session([1,2,3,4,1,2,3,5,6],6,4);
 const marks=[0,4,8,12,16,20,24,28,32].map(x=>t.mark(x));
 assert.deepEqual(marks.map(m=>m.measure),[1,2,3,4,1,2,3,5,6]);
 assert.deepEqual(marks.map(m=>m.visit),[0,1,2,3,4,5,6,7,8]);
 assert.equal(t.current(),null);
 const undo=t.undo();
 assert.equal(undo.measure,6);
 assert.equal(t.current().measure,6);
 assert.equal(t.mark(32).visit,8);
});

test('beat tapping records four beats before advancing the next bar',()=>{
 const t=engine.session([1,2,1,3],3,4);
 t.setMode('beat');
 const marks=[0,0.5,1,1.5,2,2.5].map(x=>t.mark(x));
 assert.deepEqual(marks.map(m=>m.measure),[1,1,1,1,2,2]);
 assert.deepEqual(marks.map(m=>m.beat),[1,2,3,4,1,2]);
 assert.deepEqual(marks.map(m=>m.visit),[0,0,0,0,1,1]);
 assert.equal(t.current().beat,3);
 const undone=t.undo();assert.equal(undone.beat,2);assert.equal(t.current().beat,2);
});

test('choose a later occurrence in a repeat, or deliberately change the form',()=>{
 const t=engine.session([1,2,3,1,2,4],4,4);
 assert.equal(t.selectVisit(3),true);
 assert.equal(t.current().measure,1);
 assert.equal(t.mark(24).visit,3);
 assert.equal(t.selectMeasure(4),true);
 assert.equal(t.current().measure,4);
 assert.equal(t.mark(30).measure,4);
 const single=engine.session([1,2,3],3,4);
 single.selectVisit(1);
 single.selectMeasure(1);
 assert.deepEqual(Array.from(single.getOrder()),[1,1,2,3]);
 const mark=single.mark(12);assert.equal(mark.measure,1);
 assert.equal(mark.visit,1);
});

test('ignore accidental double taps and reject unusable positions',()=>{
 const t=engine.session([1,2],2,4);
 assert.equal(t.mark(0).measure,1);
 assert.equal(t.mark(0.06),null);
 assert.equal(t.mark(1).measure,2);
 assert.equal(t.mark(2),null);
 assert.equal(t.selectVisit(99),false);
 assert.equal(t.selectMeasure(0),false);
 assert.equal(t.setMode('unrecognized'),undefined);
});


test('T marks beat one in each written bar; optional Y fills beats 2–4 without changing bar',()=>{
 const t=engine.session([1,2,3,1,2,4],4,4);
 t.setMode('hybrid');
 const hit=[
  t.markDownbeat(0),
  t.markOffbeat(0.5),
  t.markOffbeat(1),
  t.markOffbeat(1.5),
  t.markDownbeat(2),
  t.markDownbeat(4),
  t.markOffbeat(4.5),
  t.markDownbeat(6),
  t.markDownbeat(8),
  t.markDownbeat(10)
 ];
 assert.deepEqual(hit.map(m=>m.measure),[1,1,1,1,2,3,3,1,2,4]);
 assert.deepEqual(hit.map(m=>m.visit),[0,0,0,0,1,2,2,3,4,5]);
 assert.deepEqual(hit.map(m=>m.beat),[1,2,3,4,1,1,2,1,1,1]);
 assert.equal(t.nextDownbeat(),null);
 assert.equal(t.markDownbeat(12),null,'end of form cannot invent a new bar');
});

test('Y is rejected before T and after final beat; T may skip missing Y taps',()=>{
 const t=engine.session([1,2,3],3,4);t.setMode('hybrid');
 assert.equal(t.markOffbeat(0),null);
 assert.equal(t.markDownbeat(0).beat,1);
 assert.equal(t.markOffbeat(0.03),null,'debounce too-fast tap');
 assert.equal(t.markOffbeat(.4).beat,2);
 assert.equal(t.markOffbeat(.8).beat,3);
 assert.equal(t.markOffbeat(1.2).beat,4);
 assert.equal(t.markOffbeat(1.6),null,'no fifth beat in 4/4');
 assert.equal(t.current().measure,1,'score cursor remains on the current bar until T');
 assert.equal(t.nextDownbeat().measure,2);
 assert.equal(t.markDownbeat(1.6).measure,2);
 assert.equal(t.markDownbeat(3.2).measure,3,'T-only after a bar remains possible');
});

test('clicking a specific written bar retargets T; repeated passages keep distinct visit numbers',()=>{
 const t=engine.session([1,2,3,1,2,4],4,4);t.setMode('hybrid');
 assert.equal(t.selectVisit(3),true);
 assert.equal(t.nextDownbeat().measure,1);
 const repeat=t.markDownbeat(12);
 assert.deepEqual({...repeat},{time:12,measure:1,visit:3,beat:1});
 assert.equal(t.selectMeasure(2),true);
 const second=t.markDownbeat(14);
 assert.equal(second.visit,4);
 assert.equal(second.measure,2);
 assert.equal(t.undo().beat,1);
 assert.equal(t.current().measure,2);
 assert.equal(t.current().activeStarted,false);
 assert.equal(t.markDownbeat(14).visit,4);
});

test('hybrid beat count follows 3/4 and can be changed before tapping',()=>{
 const t=engine.session([1,2],2,3);t.setMode('hybrid');
 assert.equal(t.markDownbeat(0).beat,1);
 assert.equal(t.markOffbeat(.5).beat,2);
 assert.equal(t.markOffbeat(1).beat,3);
 assert.equal(t.markOffbeat(1.5),null);
 assert.equal(t.markDownbeat(1.5).measure,2);
});


test('direct score click after Y chooses a later visit of the same bar, not a backwards downbeat',()=>{
 const t=engine.session([1,2,1,3],3,4);t.setMode('hybrid');
 const first=t.markDownbeat(0);assert.equal(first.visit,0);
 assert.equal(t.markOffbeat(.5).beat,2);
 assert.equal(t.selectMeasure(1),true);
 assert.equal(t.nextDownbeat().visit,2,'existing repeat is chosen ahead of current bar');
 const second=t.markDownbeat(2);
 assert.equal(second.visit,2);assert.equal(second.measure,1);
 const manual=engine.session([1,2,3],3,4);manual.setMode('hybrid');
 manual.selectVisit(2);manual.markDownbeat(6);manual.markOffbeat(6.6);
 manual.selectMeasure(3);
 assert.deepEqual(Array.from(manual.getOrder()),[1,2,3,3],'explicit new repeat inserted after current bar');
 assert.equal(manual.markDownbeat(8).visit,3);
});
