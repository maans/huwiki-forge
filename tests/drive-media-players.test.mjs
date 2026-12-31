import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../plugins/'+p,import.meta.url),'utf8');
const mods={};
function load(id){
 if(mods[id])return mods[id];const m=/^\$:\/plugins\/huwiki\/(abc|repertoire)\/(.+)$/.exec(id);
 if(id.endsWith('/playback.js'))return {};
 if(id==='$:/core/modules/widgets/widget.js')return {widget:function(){}};
 if(!m)throw Error('missing '+id);
 mods[id]={};runInNewContext(read(m[1]+'/src/'+m[2]),{exports:mods[id],require:load,setTimeout,Promise,Map,URL,$tw:{Tiddler:function(){}}});return mods[id];
}
const id='LocalFile00000001',drive={'drive-file-id':id,'drive-file-size':'5000000','drive-file-sha256':'a'.repeat(64),text:''};
const rows=[{title:'Vals',tags:['RepertoireMelodi'],'repertoire-audio':'Vals.mp3'},{title:'Vals.mp3',type:'audio/mpeg',_canonical_uri:'./Vals.mp3',...drive},
 {title:'Vals · Øvelokalet',type:'audio/mpeg',_canonical_uri:'https://drive.google.com/file/d/'+id+'/preview',tags:['Vals'],...drive},{title:'Film',caption:'Koncert',type:'video/mp4',_canonical_uri:'./film.mp4',tags:['Vals'],...drive,'drive-file-id':'LocalFile00000002'},{title:'Side',tags:['Vals'],text:'x'}];
const wiki={allTitles:()=>rows.map(r=>r.title),getTiddler:n=>{const f=rows.find(r=>r.title===n);return f&&{fields:f};},getTiddlerText:(n,d)=>d,getTiddlersWithTag:t=>rows.filter(r=>(r.tags||[]).includes(t)).map(r=>r.title)};
const D=load('$:/plugins/huwiki/abc/drive-file.js');
test('the jukebox has the recording and the tagged sound; the TV has the tagged film',()=>{
 const [song]=load('$:/plugins/huwiki/repertoire/jukebox.js').catalogue(wiki);
 assert.deepEqual(Array.from(song.versions,v=>[v.kind,v.file,v.label]),[['audio','Vals.mp3','Vals'],['drive','Vals · Øvelokalet','Øvelokalet']]);
 const films=load('$:/plugins/huwiki/repertoire/video-gallery.js').catalogue(wiki);
 assert.deepEqual(Array.from(films,f=>[f.title,f.label,f.file,f.src,f.frame]),[['Vals','Koncert','Film','./film.mp4',false]]);
});
test('a file is only fetched in TiddlyDock, once, and is then at hand',async()=>{
 assert.equal(D.uses({},wiki,'Vals.mp3'),false);let calls=0;const blob={size:5000000};
 const win={setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},tiddlyDockMediaUpload:{load:async f=>{calls++;assert.equal(f.title,'Vals.mp3');return blob;}}};
 assert.equal(D.uses(win,wiki,'Vals.mp3'),true);assert.equal(D.uses(win,wiki,'Side'),false);assert.equal(D.ready(wiki,'Vals.mp3'),null);
 const [a,b]=await Promise.all([D.load(win,wiki,'Vals.mp3'),D.load(win,wiki,'Vals.mp3')]);assert.equal(a,blob);assert.equal(b,blob);assert.equal(calls,1);assert.equal(D.ready(wiki,'Vals.mp3'),blob);
 await assert.rejects(D.load({...win,tiddlyDockMediaUpload:{load:async()=>{throw Error('403');}}},wiki,'Film'));assert.equal(D.ready(wiki,'Film'),null);
});
