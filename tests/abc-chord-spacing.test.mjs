import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {patchChordSpacing} from '../scripts/abcjs-chord-spacing-patch.mjs';

test('ABCJS chord spacing patch survives repeated builds and preserves lyrics', () => {
  const pkg=JSON.parse(readFileSync(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8'));
  const src=JSON.parse(pkg.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text;
  const patched=patchChordSpacing(src);
  assert.equal(patchChordSpacing(patched),patched);
  assert.match(patched,/huChords\(g,false\)/);
  assert.match(patched,/huChords\(g,true\)/);
  assert.match(patched,/addFixedX\(new n\(k,m\/2,T/);
  assert.ok(patched.includes('addCentered(new f(n,0,a.width'));
  assert.throws(()=>patchChordSpacing('unrecognized renderer'),/Unrecognized/);
});
