import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadChoices,composeWiki} from '../assembler/compose.mjs';
import {buildDriveWiki} from '../assembler/drive-bridge.mjs';
import {editionIndex} from '../scripts/build-forge-home.mjs';

const root=new URL('../',import.meta.url),base='https://forge.example/assembler/';
const fetchLocal=async url=>{
 const data=await readFile(new URL('.'+new URL(url).pathname,root),'utf8');
 return {ok:true,status:200,json:async()=>JSON.parse(data),text:async()=>data};
};

test('AbcMusicStudio is a standalone Forge Edition with French default and no extra music packages',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio',language:'da-DK'},fetchLocal);
 const byTitle=new Map(tiddlers.map(t=>[t.title,t]));
 assert.equal(byTitle.get('$:/language').text,'$:/languages/fr-FR');
 assert.equal(byTitle.get('$:/languages/fr-FR').version,'5.4.1');
 assert.equal(byTitle.get('$:/languages/da-DK').version,'5.4.1');
 assert.equal(byTitle.get('$:/DefaultTiddlers').text,'[[Tune book]]');
 assert.equal(tiddlers.filter(t=>t.type==='text/vnd.abc').length,2);
 assert.deepEqual(tiddlers.filter(t=>t['plugin-type']==='plugin').map(t=>t.title),['$:/plugins/maans/abc-music-studio']);
 const usual=await composeWiki({choices,language:'da-DK'},fetchLocal);
 assert.equal(usual.tiddlers.find(t=>t.title==='$:/language').text,'$:/languages/da-DK');
});

test('both Forge homepage links and the Drive bridge point to the same new Edition',async()=>{
 const card=(await editionIndex()).find(t=>t['edition-id']==='abcmusicstudio');
 for(const key of ['demo-url-da','demo-url-en','drive-url-da','drive-url-en'])
  assert.equal(new URL(card[key]).searchParams.get('edition'),'abcmusicstudio');
 const {name,html}=await buildDriveWiki({editionId:'abcmusicstudio',language:'en-GB'},{baseUrl:base,fetcher:fetchLocal});
 assert.equal(name,'Forge · AbcMusicStudio');
 assert.match(html,/"title":"\$:\/language","text":"\$:\/languages\/fr-FR"/);
 assert.doesNotMatch(html,/1r6FPgXM1dEgSZr0imSWVgl6Bb1ec-NEB|Démo privée/);
});

test('the localized new-tune button uses one global procedure and an ordinary ABC title',async()=>{
 const choices=await loadChoices(base,fetchLocal);
 const {tiddlers}=await composeWiki({choices,editionId:'abcmusicstudio'},fetchLocal);
 const root='$:/plugins/maans/abc-music-studio';
 const content=JSON.parse(tiddlers.find(t=>t.title===root).text).tiddlers;
 for(const [lang,label] of [['fr','Nouvelle mélodie'],['en','New tune'],['da','Ny melodi']]){
  const welcome=content[root+'/Welcome/'+lang].text;
  assert.ok(welcome.includes('<<new-tune "'+label+'">>'));
  assert.doesNotMatch(welcome,/\\procedure|\$action-createtiddler/);
 }
 const procedure=content[root+'/macros'].text.split('\\procedure new-tune(label)')[1];
 assert.match(procedure,/\$basetitle=<<label>>[^>]*type="text\/vnd\.abc"/);
 assert.doesNotMatch(procedure,/\$template=|\$overwrite=/);
});
