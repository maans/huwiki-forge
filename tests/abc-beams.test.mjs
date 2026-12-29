import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {abcModules} from '../scripts/lib/abc-modules.mjs';
const load=await abcModules(),ABC=load('$:/plugins/huwiki/abc/vendor/abcjs.js'),Beams=load('$:/plugins/huwiki/abc/beams.js');
const join=(head,body)=>Beams.join(ABC,`X:1\n${head}K:C\n${body}\n`).split('K:C\n')[1].trim();
const events=s=>ABC.parseOnly(s)[0].lines.flatMap(l=>l.staff.flatMap(x=>x.voices.flat())).filter(e=>e.el_type==='note').map(e=>[e.startChar,e.duration,e.pitches?.map(p=>p.pitch)]);
test('loose quavers are joined by the beat, four to half a 4/4 bar',()=>{
 assert.equal(join('M:4/4\nL:1/8\n','A2 G E D2 E G | c d e f g a b c |'),'A2 G`E D2 E`G | c`d`e`f g`a`b`c |');
 assert.equal(join('M:3/4\nL:1/8\n','c d e f g a |'),'c`d e`f g`a |');
 assert.equal(join('M:6/8\nL:1/8\n','A B c d e f |'),'A`B`c d`e`f |');
 assert.equal(join('M:4/4\nL:1/16\n','A B c d e3 f g2 z a b2 c2 |'),'A`B`c`d e3`f g2 z a b2`c2 |');
 assert.equal(join('M:4/4\nL:1/8\n','(3A B c d "Am"e f2 z2 |'),'(3A`B`c d`"Am"e f2 z2 |');
});
test('tunes with beams, lyrics, unusual meters or a stated choice stay as written',()=>{
 for(const [head,body] of [['M:4/4\nL:1/8\n','AB c d e f g a |'],['M:4/4\nL:1/8\n','A B c d e f g a |\nw: a b c d e f g a'],['M:7/8\nL:1/8\n','A B c d e f g |'],['%%forge-beams written\nM:4/4\nL:1/8\n','A B c d |']])assert.equal(join(head,body),body);
 assert.equal(join('%%forge-beams auto\nM:4/4\nL:1/8\n','AB c d z4 |'),'AB`c`d z4 |');
});
test('notes, lengths and places in the text never change in the published examples',async()=>{
 let joined=0;
 for(const file of ['plugins/audiosuite-examples/dist/plugin.json','plugins/lessons-folk/dist/plugin.json','plugins/lessons-rhythm/dist/plugin.json','plugins/lessons-basic/dist/plugin.json']){
  const plugin=JSON.parse(await readFile(new URL('../'+file,import.meta.url),'utf8'));
  for(const t of Object.values(JSON.parse((plugin[0]||plugin).text).tiddlers)){
   const source=t['abc-source'];if(!source||!/^K:/m.test(source))continue;
   const out=Beams.join(ABC,source);assert.equal(out.length,source.length);assert.equal(out.replaceAll('`',' '),source.replaceAll('`',' '));assert.deepEqual(events(out),events(source));if(out!==source)joined++;
  }
 }
 assert.ok(joined>=3);
});
