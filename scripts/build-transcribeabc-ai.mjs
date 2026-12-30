// Builds the TranscribeABC AI plugin: node scripts/build-transcribeabc-ai.mjs [--check]
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const root=new URL('../plugins/transcribeabc-ai/',import.meta.url),id='$:/plugins/huwiki/transcribeabc-ai',tiddlers={};
const read=name=>readFile(new URL('src/'+name,root),'utf8');
const add=(name,text,fields={})=>{tiddlers[id+'/'+name]={title:id+'/'+name,text,...fields};};
// These two are AI Forge's own files, copied so an older AI Forge also works.
const shared=async name=>JSON.parse(await readFile(new URL('../ai/src/'+name+'.json',root),'utf8')).text.replace('$:/plugins/huwiki/ai/'+name,id+'/'+name);
for(const [name,kind] of [['voices.js','library'],['connection.js','library'],['progress.js','library'],['widget.js','widget']]){const text=['connection.js','progress.js'].includes(name)?await shared(name):await read(name);new Script(text,{filename:name});add(name,text,{type:'application/javascript','module-type':kind});}
add('panel',await read('panel.tid'),{tags:'$:/tags/ViewTemplate','list-after':'$:/core/ui/ViewTemplate/body'});
add('tool',await read('tool.tid'),{tags:'$:/tags/HUWiki/AI/Tiddler','ai-when':'[<currentTiddler>has[abc-source]has[repertoire-audio]has[repertoire-audio-sync]!has[draft.of]!has[voices-from]]'});
add('style',await read('style.css'),{tags:'$:/tags/Stylesheet'});
add('readme',await read('readme.tid'));
const sound='Two Lamps · recording';
tiddlers[sound]={title:sound,type:'audio/mpeg',text:(await readFile(new URL('src/two-lamps.mp3',root))).toString('base64')};
const next=JSON.stringify({title:id,name:'TranscribeABC AI',version:'0.3.0',author:'TiddlyWiki Forge',license:'MIT',list:'readme',description:'Several voices from a recording, with your own AI · Flere stemmer fra en optagelse, med din egen AI',dependents:'$:/plugins/huwiki/audiosuite-abc $:/plugins/huwiki/ai',type:'application/json','plugin-type':'plugin','core-version':'>=5.4.0','requires-reload':'yes',stability:'experimental',text:JSON.stringify({tiddlers})})+'\n';
const target=new URL('dist/plugin.json',root);
if(process.argv.includes('--check'))assert.equal(await readFile(target,'utf8'),next,'transcribeabc-ai is stale');
else{await mkdir(new URL('dist/',root),{recursive:true});await writeFile(target,next);}
