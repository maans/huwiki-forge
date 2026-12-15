import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import path from "node:path";

const root=path.resolve(import.meta.dirname,"..");
const pkg=JSON.parse(await readFile(path.join(root,"plugins/abc/dist/plugin.json"),"utf8"));
const tiddlers=JSON.parse(pkg.text).tiddlers;
const module={exports:{}};
runInNewContext(tiddlers["$:/plugins/huwiki/abc/floating-mixer.js"].text,{
 exports:module.exports,
 require(name){
  assert.ok(/^\$:\/plugins\/huwiki\/abc\//.test(name),"Mixer uses only ABC libraries");
  return {};
 }
});
const caption=module.exports.displayMusicTitle;

function makeWiki(records){
 return {getTiddler(title){return records[title];}};
}

test("Mini mixers show a melody without the verified orchestra prefix",()=>{
 const orchestra="SilbaÄtno",full="SilbaÄtno · Låt från Dalarne";
 const wiki=makeWiki({
  ["Repertoire/Orkestre/"+encodeURIComponent(orchestra)]:{fields:{"repertoire-kind":"orchestra",name:orchestra}},
  [full]:{fields:{title:full,tags:["ABC",orchestra,orchestra+"Track"]}}
 });
 assert.equal(caption(wiki,full),"Låt från Dalarne");
 assert.equal(caption(wiki,"SilbaÄtno · Brudmarch från Jämtland"),"Brudmarch från Jämtland");
 assert.equal(caption(wiki,"SilbaÄtno · Låt från Dalarne"),"Låt från Dalarne");
});

test("Mini mixer titles do not strip non-orchestra title prefixes",()=>{
 const wiki=makeWiki({
  "Balkan · 7/8":{fields:{title:"Balkan · 7/8",tags:["Balkan","ABC"]}},
  "SilbaÄtno · Title":{fields:{title:"SilbaÄtno · Title",tags:"ABC SilbaÄtno SilbaÄtnoTrack"}}
 });
 assert.equal(caption(wiki,"Balkan · 7/8"),"Balkan · 7/8");
 assert.equal(caption(null,"SilbaÄtno · Title"),"SilbaÄtno · Title");
 assert.equal(caption(wiki,"SilbaÄtno · Title"),"Title","serialized orchestra tags are supported");
 assert.equal(caption(wiki,"Englishman in New York"),"Englishman in New York");
});

test("Mixer retains full source identity, while visible title and play labels are short",()=>{
 const js=tiddlers["$:/plugins/huwiki/abc/floating-mixer.js"].text;
 assert.match(js,/storeKey='huwabc-mini-mixer-layout-v3-'\+musicTitle/);
 assert.match(js,/huwabc-mini-mixer-title',caption/);
 assert.match(js,/title\.setAttribute\('aria-label',caption/);
 assert.match(js,/play\.setAttribute\('aria-label',caption/);
 assert.doesNotMatch(js,/huwabc-mini-mixer-title',musicTitle/);
});

test("Newly opened scores prefer the visible sidebar, but manual detach and desk mode remain possible",()=>{
 const js=tiddlers["$:/plugins/huwiki/abc/floating-mixer.js"].text;
 const score=tiddlers["$:/plugins/huwiki/abc/score-widget.js"].text;
 assert.match(js,/var manuallyDetached=!!options\.initialFloating/);
 assert.match(js,/var floating=manuallyDetached/);
 assert.doesNotMatch(js,/options\.initialFloating\s*\|\|\s*initial\.floating/,"an old floating preference must not hide a new score's sidebar");
 assert.match(js,/if\(!floating\)\{detach\(\);return;\}\s*setDetached\(false\);\s*layout\(false\)/,"dock/detach button explicitly switches modes");
 assert.match(js,/!manuallyDetached&&floating&&sidebarVisible\(\)/,"showing an already visible sidebar automatically redocks");
 assert.match(js,/function onResize\(\)[\s\S]*?!manuallyDetached&&floating&&sidebarVisible\(\)/);
 assert.match(score,/mixer\.show\(\{anchor:anchor,floating:desk\}\)/,"ordinary score button must not force a floating mixer");
});


test("A visible sidebar keeps tall mixers docked; hidden show-button markup does not force a floating overlay",()=>{
 const js=tiddlers["$:/plugins/huwiki/abc/floating-mixer.js"].text;
 assert.doesNotMatch(js,/if\(doc\.querySelector\('\.tc-show-sidebar-btn'\)\)return false/);
 assert.match(js,/function sidebarAvailable\(doc,wiki\)[\s\S]*?target\.getBoundingClientRect\(\)/);
 assert.match(js,/function sidebarVisible\(\)\{return canDock&&sidebarAvailable\(doc,wiki\);\}/);
 const reveal=js.slice(js.indexOf("function revealDocked("),js.indexOf("function show(",js.indexOf("function revealDocked(")));
 assert.doesNotMatch(reveal,/r\.bottom>win\.innerHeight/,"tall docked mixer must be scrollable in sidebar");
 assert.match(reveal,/if\(!sidebarVisible\(\)\)/,"only a genuinely unavailable sidebar triggers fallback");
});

test("Repertoire song players prefer the visible sidebar and keep explicit desk/fullscreen floating behavior",async()=>{
 const minimal=tiddlers["$:/plugins/huwiki/abc/minimal-player.js"].text;
 const score=tiddlers["$:/plugins/huwiki/abc/score-widget.js"].text;
 const book=await readFile(path.join(root,"plugins/repertoire/src/book-widget.js"),"utf8");
 assert.match(minimal,/options\.audio!==false&&options\.sidebarMixer&&[\s\S]*?ensureMiniMixer\(\)\.show\(\)/,
  "opening a song with the sidebar visible automatically shows its mixer");
 assert.doesNotMatch(minimal,/initialFloating:!options\.sidebarMixer/);
 assert.match(minimal,/openMixer:function\(anchor\)[\s\S]*?floating:!!\(options\.floatingMixer/);
 assert.match(score,/sidebarMixer:self\._standaloneView\|\|!!host\.closest\("\.huwrep-book"\)/);
 assert.match(score,/floating:desk/,"desk keeps its intended floating mixer");
 assert.doesNotMatch(book,/initialFloating:true,onTransportState/);
 assert.doesNotMatch(book,/_videoMixer\.show\(\{anchor:anchor,floating:true\}\)/);
});
