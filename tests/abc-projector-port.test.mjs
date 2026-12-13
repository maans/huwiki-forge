import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
const pkg=JSON.parse(await readFile(new URL("../plugins/abc/dist/plugin.json",import.meta.url),"utf8"));
const all=JSON.parse(pkg.text).tiddlers,prefix="$:/plugins/huwiki/abc/";
function load(name){
 const module={exports:{}};
 runInNewContext(all[prefix+name].text,{exports:module.exports,require(path){
   if(path===prefix+"projector-sources.js")return load("projector-sources.js");
   if(path===prefix+"chord-overview.js")return {describe:()=>({rows:[],transcription:{lines:[]}})};
   if(path==="$:/plugins/huwiki/repertoire/model.js")throw Error("No Repertoire installed");
   return {};
 }});
 return module.exports;
}
test("Music and Repertoire share projector, transport and lyric modules",()=>{
 assert.equal(pkg.version,"0.3.120");
 for(const name of ["projector.js","projector-sources.js","projector-view.js","projector-window","floating-mixer.js","song-views.js","chord-overview.js","metronome.js","performance-timeline.js","transport-controls.js","transport-follow.js","projector.css","song-and-transport.css"])
  assert.ok(all[prefix+name],name);
 assert.equal(all[prefix+"projector-view.js"]["module-type"],"widget");
 for(const name of ["projector.css","song-and-transport.css"])assert.equal(all[prefix+name].tags,"$:/tags/Stylesheet");
 assert.doesNotMatch(all[prefix+"song-and-transport.css"].text,/\.sanghu-reader/);
 assert.match(all[prefix+"projector-window"].text,/<\\$huwabc-projector-view/);
});
test("Projector can show manual slides and a pause without Repertoire installed",()=>{
 const projector=load("projector.js");
 const deck=projector.buildDeck({title:"Demo",fields:{"repertoire-projector-slides":JSON.stringify({slides:[{label:"Verse",lines:["One","Two"]}]})}});
 assert.equal(deck.sourceKind,"custom-inline");
 assert.deepEqual(Array.from(deck.slides[0].lines),["One","Two"]);
 const pause=projector.buildDeck({title:"Demo",fields:{},sourceId:"pause",language:"da"});
 assert.equal(pause.sourceKind,"pause");
 assert.equal(pause.slides[0].lines[0],"Pause");
});
test("Embedded YouTube never starts automatically",()=>{
 const src=all[prefix+"mini-youtube.js"].text;
 assert.match(src,/autoplay=0/);
 assert.doesNotMatch(src,/autoplay=1/);
});
