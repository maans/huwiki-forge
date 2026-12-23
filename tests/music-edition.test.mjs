import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {loadEdition,assembleHtml,CORE_LIBRARY_MARKER} from "../assembler/assemble.mjs";

const root=path.resolve(import.meta.dirname,"..");
async function localFetch(url){
 const {origin,pathname}=new URL(url);
 if(origin!=="https://forge.example"||!pathname.startsWith("/huwiki-forge/"))return {ok:false,status:403};
 try{
  const data=await readFile(path.join(root,pathname.slice("/huwiki-forge/".length)),"utf8");
  return {ok:true,status:200,json:async()=>JSON.parse(data)};
 }catch(err){return {ok:false,status:404};}
}

test("Music Edition bundles the importer and all six lessons with ABC in one dependency-safe manifest",async()=>{
 const {manifest,tiddlers}=await loadEdition("https://forge.example/huwiki-forge/editions/music/manifest.json",localFetch);
 assert.equal(manifest.id,"music");
 assert.equal(manifest.coreVersion,"5.4.1");
 assert.equal(manifest.version,"0.1.4-test.1");
 assert.equal(tiddlers.length,32); // 13 packages, 6 config entries, 11 shared tiddlers and 2 Jingle examples
 const byTitle=new Map(tiddlers.map(t=>[t.title,t]));
  for(const title of ["$:/config/HUWikiPluginLibrary","$:/config/HUWikiCommunity","HUWiki Community","$:/huwiki/forge/page-control"])assert.ok(byTitle.has(title),title+" missing from Edition");
 assert.equal(byTitle.size,tiddlers.length);
 for(const title of [
 "$:/plugins/huwiki/abc",
 "$:/plugins/huwiki/music",
 "$:/plugins/huwiki/repertoire",
 "$:/plugins/huwiki/musescore-import",
 "$:/plugins/huwiki/lessons-basic",
 "$:/plugins/huwiki/lessons-jazz",
 "$:/plugins/huwiki/lessons-rhythm",
 "$:/plugins/huwiki/lessons-balkan",
 "$:/plugins/huwiki/lessons-india",
 "$:/plugins/huwiki/lessons-folk",
 "$:/plugins/huwiki/site-publisher",
 "$:/plugins/huwiki/print-article",
 "$:/themes/huwiki/modern",
 "$:/DefaultTiddlers",
 "$:/theme"
 ])assert.ok(byTitle.has(title),title);
 assert.equal(byTitle.get("$:/theme").text,"$:/themes/huwiki/modern");
 assert.equal(byTitle.get("$:/DefaultTiddlers").text,"[[HUWiki Musik – Start]] [[TiddlyWiki Jingle – Følgeafspiller]]");
 assert.equal(byTitle.get("$:/plugins/huwiki/music").dependents,"$:/plugins/huwiki/abc");
 for(const t of tiddlers.filter(t=>t.title.startsWith("$:/plugins/huwiki/lessons-"))){
  assert.equal(t.dependents,"$:/plugins/huwiki/abc",t.title);
 }
 assert.equal(byTitle.get("$:/plugins/huwiki/abc").version,JSON.parse(await readFile(path.join(root,"plugins/abc/plugin-info.json"),"utf8")).version);
 const jingle=byTitle.get("TiddlyWiki Jingle");
 assert.ok(jingle,"TiddlyWiki Jingle must be shipped as an editable tiddler");
 assert.equal(jingle["abc-swing"],"66");
 assert.equal(jingle["abc-font"],"petaluma");
 const voices=JSON.parse(jingle["abc-accompaniment"]).voiceSettings;
 assert.deepEqual([voices["0"].instrument,voices["0"].volume],[11,80],"vibraphone lead at 80 percent");
 assert.deepEqual([voices["1"].instrument,voices["1"].volume],[57,65],"second voice trombone");
 assert.deepEqual([voices["2"].instrument,voices["2"].volume],[57,65],"third voice trombone");
 assert.deepEqual([voices["3"].instrument,voices["3"].volume],[26,23],"fourth voice jazz guitar");
 assert.equal(voices["4"].volume,12,"fifth voice soft bass doubling");
 assert.match(jingle["abc-source"],/^V:5 clef=bass-8$/m,"fifth voice in octave-transposing bass clef");
 assert.match(byTitle.get("TiddlyWiki Jingle – Følgeafspiller").text,/abc-player/);
 const abc=JSON.parse(byTitle.get("$:/plugins/huwiki/abc").text).tiddlers;
 assert.ok(abc["$:/plugins/huwiki/abc/follow-viewport.js"]);
 assert.match(abc["$:/plugins/huwiki/abc/follow-viewport.js"].text,/querySelectorAll\('\.huwabc-follow-chord-label'\)/);
 assert.ok(!abc["$:/plugins/huwiki/abc/accompaniment.js"].text.includes("Dronen holder fast Sa/Pa"));
 const mixerSource=abc["$:/plugins/huwiki/abc/accompaniment.js"].text;
 assert.ok(mixerSource.includes("mixer.appendChild(voiceHost)"),"written voices must be inside the mixer");
 assert.ok(mixerSource.indexOf("mixer.appendChild(voiceHost)") < mixerSource.indexOf("mixer.appendChild(accompChannels)"),"written voices must be first");
 assert.ok(mixerSource.includes("accompGrid.appendChild(wrap)"),"backing channels must be in their own lower group");
 assert.match(mixerSource,/\{\s*inline:\s*true(?:\s*,|\s*\})/,"written parts must not need a second opening");
 assert.ok(abc["$:/plugins/huwiki/abc/voice-controls.js"].text.includes("inline ? 'section' : 'details'"),"inline voices must not be hidden inside a second fold");
 assert.ok(abc["$:/plugins/huwiki/abc/styles.css"].text.includes(".huwabc-score .huwabc-mixer[hidden]"),"hidden mixer should really stay hidden");
 assert.ok(abc["$:/plugins/huwiki/abc/score-widget.js"].text.includes("querySelector('.huwabc-accomp-channels-grid')"),"swing should be in the audio settings, not above the voices");
 assert.match(abc["$:/plugins/huwiki/abc/minimal-player.css"].text,/huwabc-follow-backdrop/,"protect score camera background");
 assert.match(abc["$:/plugins/huwiki/abc/ExampleMacros"].text,/\\procedure abc-player/);
 const importer=byTitle.get("$:/plugins/huwiki/musescore-import");
 assert.equal(importer.version,JSON.parse(await readFile(path.join(root,"plugins/musescore-import/plugin-info.json"),"utf8")).version);
 const internal=JSON.parse(importer.text).tiddlers;
 assert.ok(internal[importer.title+"/converter.js"]);
 assert.ok(internal[importer.title+"/widget.js"]);
 assert.ok(internal[importer.title+"/abcjs.js"]);
 assert.ok(internal[importer.title+"/jszip.js"]);
 assert.ok(internal[importer.title+"/license"]);
 assert.ok(internal[importer.title+"/readme-en"]);
 assert.ok(internal[importer.title+"/readme-da"]);
 assert.ok(internal[importer.title+"/widget.js"].text.includes("tm-import-tiddlers"),"The importer must use TiddlyWiki's native import review");
 assert.ok(!internal[importer.title+"/widget.js"].text.includes("google.script.run"));
});

test("Music Edition plugin packages contain unique internal titles",async()=>{
 const {tiddlers}=await loadEdition("https://forge.example/huwiki-forge/editions/music/manifest.json",localFetch);
 const names=new Map();
 for(const plugin of tiddlers.filter(t=>t["plugin-type"]==="plugin"||t["plugin-type"]==="theme")){
  const content=JSON.parse(plugin.text).tiddlers;
  for(const title of Object.keys(content)){
    if(names.has(title))assert.fail(title+" is defined by "+names.get(title)+" and "+plugin.title);
    names.set(title,plugin.title);
  }
 }
 assert.ok(names.size>=200,"Edition should include the actual music interface and teaching material");
});

test("Music Edition can be assembled into one HTML wiki with its importer",async()=>{
 const {tiddlers}=await loadEdition("https://forge.example/huwiki-forge/editions/music/manifest.json",localFetch);
 const core=await readFile(path.join(root,"core/empty.html"),"utf8");
 const html=assembleHtml(core,tiddlers);
 const marker=html.indexOf(CORE_LIBRARY_MARKER);
 assert.ok(marker>0);
 for(const title of [
 "$:/plugins/huwiki/abc",
 "$:/plugins/huwiki/music",
 "$:/plugins/huwiki/repertoire",
 "$:/plugins/huwiki/musescore-import",
 "$:/plugins/huwiki/lessons-balkan",
 "$:/plugins/huwiki/site-publisher"
 ])assert.ok(html.indexOf('"title":"'+title+'"')<marker,title);
 assert.ok(html.length>core.length+2_000_000);
});

test("Music Edition connects both languages to the shared workshop and includes only reusable settings",async()=>{
 const {manifest,tiddlers}=await loadEdition("https://forge.example/huwiki-forge/editions/music/manifest.json",localFetch);
 const lookup=new Map(tiddlers.map(t=>[t.title,t]));
 const catalog=JSON.parse(await readFile(path.join(root,"catalog/editions.json"),"utf8"));
 assert.equal(manifest.version,catalog.editions.find(e=>e.id==="music").version);
 const music=JSON.parse(lookup.get("$:/plugins/huwiki/music").text).tiddlers;
 const abc=JSON.parse(lookup.get("$:/plugins/huwiki/abc").text).tiddlers;
 const workshop="HUWiki ABC – Akkordværksted";
 assert.match(abc[workshop].text,/huwiki-abc-grip-workshop/);
 for(const lang of ["da","en"]){
  const key="huwiki-text-"+lang,start=music["HUWiki Musik – Start"][key];
  assert.ok(start.includes(workshop)&&start.indexOf(workshop)<start.indexOf("HUWiki Musik – Artikler"));
  assert.ok(music["HUWiki Musik – Hjælp"][key].includes(workshop));
  assert.ok(music["HUWiki Musik – Værksted"][key].includes('<$huwiki-music-new kind="tab"/>'));
 }
 assert.equal(lookup.get("$:/config/huwiki/repertoire/ViewMenu").text,"direct");
 assert.equal(lookup.get("$:/config/huwiki/repertoire/CapoScope").text,"song");
 assert.deepEqual(tiddlers.filter(t=>t["abc-source"]).map(t=>t.title),["TiddlyWiki Jingle"]);
 const css=music["$:/plugins/huwiki/music/chord-sheets.css"];
 assert.equal(css.tags,"$:/tags/Stylesheet");
 assert.match(css.text,/\.huwabc-annotation-token\s*\{\s*display:inline-grid/);
 assert.match(css.text,/\.huwabc-bass-chart/);
});

test("ABC with TAB can be found under either filter without mounting a second guitar editor",async()=>{
 const {runInNewContext}=await import("node:vm");
 const pkg=JSON.parse(await readFile(path.join(root,"plugins/music/dist/plugin.json"),"utf8"));
 const content=JSON.parse(pkg.text).tiddlers;
 const data={};
 runInNewContext(content[pkg.title+"/data.js"].text,{exports:data});
 const items=[
  {title:"A","abc-source":"X:1\nK:C\nC4|","abc-tabs":"yes"},
  {title:"B","abc-source":"X:2\nK:C\nE4|","abc-tabs":"no"},
  {title:"C","guitar-tab":"[]"}
 ].map(fields=>({fields}));
 const rows=data.list({eachTiddlerPlusShadows:visit=>items.forEach(t=>visit(t,t.fields.title))});
 assert.deepEqual(Array.from(rows,r=>Array.from(r.types)),[["abc","tab"],["abc"],["tab"]]);
 assert.deepEqual(Array.from(data.kinds(items[0])),["abc"]);
});

test("the workshop and Jingle share stable targets and one player per example in either language",async()=>{
 const {tiddlers}=await loadEdition("https://forge.example/huwiki-forge/editions/music/manifest.json",localFetch);
 const lookup=new Map(tiddlers.map(t=>[t.title,t]));
 const abc=JSON.parse(lookup.get("$:/plugins/huwiki/abc").text).tiddlers;
 const workshop=abc["HUWiki ABC – Akkordværksted"].text;
 assert.equal(workshop.split("<$huwiki-abc-grip-workshop/>").length-1,1);
 for(const [da,en,target] of [
  ["ABC-nodeværksted","ABC score workshop","HUWiki ABC – Nodeværksted"],
  ["Musikværksted","Music workshop","HUWiki Musik – Værksted"]
 ]){
  assert.ok(workshop.includes("[["+da+"|"+target+"]]"));
  assert.ok(workshop.includes("[["+en+"|"+target+"]]"));
 }
 const item=lookup.get("TiddlyWiki Jingle – Følgeafspiller");
 assert.equal(item["huwiki-title-da"],item.title);
 assert.equal(item["huwiki-title-en"],"TiddlyWiki Jingle – Follow player");
 const calls=item.text.match(/<<abc-player [^>]+>>/g);
 assert.equal(calls.length,2);
 assert.match(calls[0],/mode:"follow"/);
 assert.match(calls[1],/mode:"chords"/);
 for(const call of calls)assert.match(call,/tiddler:"TiddlyWiki Jingle"/);
 for(const t of [item,lookup.get("TiddlyWiki Jingle")]){
  assert.ok(t.text.includes("[[Follow player and macros|HUWiki ABC – Følgeafspiller og makroer]]"));
  assert.ok(t.text.includes("[[HUWiki ABC – Følgeafspiller og makroer]]"));
 }
});
