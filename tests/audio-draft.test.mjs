import test from 'node:test';
import assert from 'node:assert/strict';
import {draft} from '../research/audio/draft.mjs';
const a={pitchMidi:69,startTimeSeconds:0.487619,durationSeconds:1.021678,amplitude:0.624};
const params={beats:4,bpm:120,swing:0.5,seconds:2};
test('Basic Pitch JS event yields one tied tone and preserves raw offsets',()=>{
 const x=draft([a],params);
 assert.match(x.abc,/z z =A- =A- =A- =A z z \|\]$/);
 assert.equal(x.timing[0].seconds[0],a.startTimeSeconds);assert.deepEqual(x.issues,[]);
});
test('unknown pitches, weak events and overlapping voices never fill in notes',()=>{
 for(const data of [[{...a,pitchMidi:null}],[{...a,amplitude:0.1}],[a,a], [{...a,startTimeSeconds:-1}]]){
  const x=draft(data,params);assert.ok(x.issues.length);assert.match(x.abc,/z z z z z z z z \|\]$/);
 }
});
test('swing maps a delayed offbeat, complete bars only, rejected timing stays visible',()=>{
 const delayed={...a,startTimeSeconds:0.499,durationSeconds:0.251};
 const x=draft([delayed],{beats:3,bpm:80,swing:2/3,seconds:2.25});
 assert.match(x.abc,/z =A z z z z \|\]$/);
 assert.throws(()=>draft([a],{...params,seconds:1.75}));
 assert.equal(draft([{...a,startTimeSeconds:0.123}],params).issues[0].reason,'timing uncertain');
});
