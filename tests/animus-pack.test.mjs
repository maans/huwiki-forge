import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {execFileSync} from 'node:child_process';
const plugin=JSON.parse(await readFile(new URL('../plugins/animus-pack/dist/plugin.json',import.meta.url),'utf8')),t=JSON.parse(plugin.text).tiddlers;
test('the AniMus pack plugin is built from its sources and needs AniMus',()=>{
 execFileSync(process.execPath,[new URL('../scripts/build-animus-pack.mjs',import.meta.url).pathname,'--check']);
 assert.equal(plugin.dependents,'$:/plugins/huwiki/musical');
});
test('only what the pack holds exactly is left out when the wiki is saved',()=>{
 const core=/-\[all\[tiddlers\]animuspackheld\[\]\] \$\(publishFilter\)\$/;
 assert.match(t['$:/core/save/all'].text,core);assert.match(t['$:/config/SaverFilter'].text,/-\[animuspackheld\[\]\]/);
});
