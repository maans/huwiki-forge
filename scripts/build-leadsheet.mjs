// Builds the Lead Sheet plugin: node scripts/build-leadsheet.mjs [--check]
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const root=new URL('../plugins/leadsheet/',import.meta.url),id='$:/plugins/huwiki/leadsheet',tiddlers={};
const read=name=>readFile(new URL('src/'+name,root),'utf8');
const add=(name,text,fields={})=>{tiddlers[id+'/'+name]={title:id+'/'+name,text,...fields};};
for(const name of ['hear.js','lead.js','ear.js']){const text=await read(name);new Script(text,{filename:name});add(name,text,{type:'application/javascript','module-type':'library'});}
// Spotify's trained numbers, byte for byte: 35,697 of them.
const weights=(await read('basic-pitch-weights.txt')).trim(),bytes=Buffer.from(weights,'base64');
assert.equal(bytes.length,35697*4);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'b6510544fcbe560a66d1858ffb2f8b7e3ceeb9477493c8ece99e730055b61920');
add('basic-pitch-weights',weights,{type:'text/plain'});
add('license',await readFile(new URL('LICENSE-basic-pitch.txt',root),'utf8'),{type:'text/plain'});
add('readme',await read('readme.tid'));
const next=JSON.stringify({title:id,name:'Lead Sheet',version:'0.2.0',author:'TiddlyWiki Forge',license:'MIT, Apache-2.0 (Basic Pitch)',list:'readme license',description:'Melody, bass and chord symbols from a recording, without AI services · Melodi, bas og becifring fra en optagelse, uden AI-tjenester',dependents:'$:/plugins/huwiki/audiosuite-abc',type:'application/json','plugin-type':'plugin','core-version':'>=5.4.0','requires-reload':'yes',stability:'experimental',text:JSON.stringify({tiddlers})})+'\n';
const target=new URL('dist/plugin.json',root);
if(process.argv.includes('--check'))assert.equal(await readFile(target,'utf8'),next,'leadsheet is stale');
else{await mkdir(new URL('dist/',root),{recursive:true});await writeFile(target,next);}
