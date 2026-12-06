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
