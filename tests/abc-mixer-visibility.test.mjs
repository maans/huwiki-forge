import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const api = {};
runInNewContext(readFileSync(new URL('../plugins/abc/src/mixer-visibility.js', import.meta.url), 'utf8'), {exports:api});
const {create} = api;
const parts = ['alto', 'tenor', 'piano'].map(id => ({id}));
const groups = [{name:'Saxer', ids:['alto', 'tenor']}];

test('visual solo, hide and restore are independent of the source layout', () => {
 const view = create();
 const ids = () => view.visible(parts, groups).map(part => part.id);
 view.cycle('group:Saxer');
 assert.deepEqual(ids(), ['alto', 'tenor']);
 view.cycle('part:piano');
 assert.deepEqual(ids(), ['piano']);
 view.cycle('part:piano');
 assert.deepEqual(ids(), ['alto', 'tenor']);
 view.cycle('group:Saxer');
 view.cycle('group:Saxer');
 assert.deepEqual(ids(), []);
 view.cycle('part:alto');
 assert.deepEqual(ids(), ['alto']);
 view.reset();
 assert.deepEqual(ids(), ['alto', 'tenor', 'piano']);
});

test('refreshing score grouping discards obsolete keys and retains surviving visibility choices', () => {
 const view = create({'group:Old':'solo', 'part:removed':'hidden', 'part:tenor':'hidden'});
 view.reconcile(parts, groups);
 assert.deepEqual({...view.modes}, {'part:tenor':'hidden'});
 assert.deepEqual(view.visible(parts, groups).map(part => part.id), ['alto', 'piano']);
});
