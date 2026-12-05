import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const hit = {};
runInNewContext(readFileSync(new URL('../plugins/abc/src/score-hit.js', import.meta.url), 'utf8'), {exports:hit});
const events = [0,1,2,3,0,1,2,3].map((source, i) => ({
 type:'event', milliseconds:i * 400, measureNumber:Math.floor(source / 2),
 measureStart:source % 2 === 0, startChar:source + 40, startCharArray:[source + 40,source + 100]
}));

test('a glyph in another voice and a blank measure follow the active repeat pass', () => {
 const middle = {sourceChar:103};
 assert.equal(hit.position(null,middle,events,null).milliseconds,1200);
 assert.equal(hit.position(null,middle,events,1650).milliseconds,2800);
 assert.equal(hit.position(null,{measure:1},events,1700).milliseconds,2400);
});

test('a tied continuation without its own cursor event keeps its performed onset at practice tempo', () => {
 const target = {};
 const tied = {sourceChar:67,element:{currentTrackMilliseconds:[300,2700]},target};
 const event = hit.position({getBpm:()=>100},tied,events,1780,150);
 assert.equal(event.milliseconds,1800);
 assert.equal(event.elements[0][0],target);
});
