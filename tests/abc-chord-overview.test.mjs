import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import path from "node:path";

const root=path.resolve(import.meta.dirname,"..");

// The overview module is pure until mount(): exercise the same source-based
// grouping used by the real ABC player without a browser or fake SVG canvas.
test("ABC chord overview shows every bar with part names and repeat signs",async()=>{
 const src=await readFile(path.join(root,"plugins/abc/src/chord-overview.js"),"utf8");
 const chords=["E7","A7","Dm","E7","E7","Am","E7","Dm","E7","Dm","E7","Am"];
 let index=0;
 const counts=[1,1,1,1,2,2,2,2];
 const chart={chords:[],measures:[]};
 counts.forEach((count,i)=>{
  const bar={number:i+1,chords:[]};
  for(let j=0;j<count;j++){
   const ch={name:chords[index],index:index,startChar:index*9,time:index*.5};
   chart.chords.push(ch);bar.chords.push(ch);index++;
  }
  chart.measures.push(bar);
 });
 const module={};
 runInNewContext(src,{exports:module,require(name){
  if(name==="$:/plugins/huwiki/abc/chord-chart.js")return {extract:()=>chart,atEvent:(chart,event)=>event.index};
  if(name==="$:/plugins/huwiki/abc/mini-recording.js")return {cues:()=>[],measureAtTime:()=>null};
  assert.fail('Unexpected module '+name);
 }});
 const abc=String.raw`X:1
T:Oh verden
M:4/4
K:Am
P:A
|: "E7"z4 | "A7"z4 | "Dm"z4 | "E7"z4 :|
P:B
|: "E7"z2 "Am"z2 | "E7"z2 "Dm"z2 | "E7"z2 "Dm"z2 | "E7"z2 "Am"z2 :|`;
 const info=module.describe({},abc,4,{"abc-double-time-section":"B"});
 assert.equal(info.rows.length,2);
 assert.equal(JSON.stringify(info.rows.map(r=>r.name)),JSON.stringify(["A","B"]));
 assert.equal(JSON.stringify(info.rows.map(r=>r.bars.length)),JSON.stringify([4,4]));
 assert.equal(info.rows[0].startRepeat,true);
 assert.equal(info.rows[0].endRepeat,true);
 assert.equal(info.rows[1].startRepeat,true);
 assert.equal(info.rows[1].endRepeat,true);
 assert.equal(info.rows[0].doubleTime,false);
 assert.equal(info.rows[1].doubleTime,true);
 assert.equal(JSON.stringify(info.rows.map(r=>r.bars.map(b=>b.chords.map(c=>c.name)))),
  JSON.stringify([
   [["E7"],["A7"],["Dm"],["E7"]],
   [["E7","Am"],["E7","Dm"],["E7","Dm"],["E7","Am"]]
  ]));
});

test("Balkan 4/4 B doubles backing attacks without changing written bar durations",async()=>{
 const source=await readFile(path.join(root,"plugins/abc/src/meter-arranger.js"),"utf8");
 const module={};
 runInNewContext(source,{exports:module,require(name){
  if(name==="$:/plugins/huwiki/abc/jazz-engine.js")return {chordFifth:()=>7};
  assert.equal(name,"$:/plugins/huwiki/abc/balkan7.js");
  return {styles:{},patterns:{}};
 }});
 const timeline={bars:[],chords:[]};
 for(let i=0;i<8;i++){
  timeline.bars.push({index:i,sourceBar:i,start:i,end:i+1,duration:1,meter:{num:4,den:4}});
  timeline.chords.push({start:i,name:i<4?"E7":"Am"});
  timeline.chords.push({start:i+.5,name:i<4?"E7":"Dm"});
 }
 const seeds=Array.from({length:64},(_,i)=>({cmd:"note",start:i/8,pitch:48,volume:96}));
 const chords=seeds.map(s=>({...s,pitch:60}));
 const form={sections:[{id:"A",start:0,end:4},{id:"B",start:4,end:8}]};
 const c={enabled:true,bass:"balkan",chords:"balkan",drums:"balkan",bassVolume:70,chordVolume:70,drumVolume:35,variation:0};
 const arranged=module.generate("balkan-44",timeline,form,c,"M:4/4\nK:Am",{"abc-double-time-section":"B"},seeds,chords,false,{wood:{accent:76,beat:77}});
 assert.equal(arranged.bars.length,8);
 assert.ok(arranged.bars.slice(0,4).every(b=>!b.doubleTime));
 assert.ok(arranged.bars.slice(4).every(b=>b.doubleTime));
 assert.ok(arranged.bars.every(b=>Math.abs(b.end-b.start-1)<1e-7));
 function attacks(events,bar){
  return new Set(events.filter(e=>e.start>=bar-1e-7&&e.start<bar+1-1e-7).map(e=>e.start.toFixed(5))).size;
 }
 assert.equal(attacks(arranged.bass,0),2);
 assert.equal(attacks(arranged.bass,4),4);
 assert.equal(attacks(arranged.chords,0),2);
 assert.equal(attacks(arranged.chords,4),4);
 assert.equal(attacks(arranged.drums,0),4);
 assert.equal(attacks(arranged.drums,4),8);
});

test("Chord-only overview keeps ABCJS wrappers out of normal layout while preserving audio DOM",async()=>{
 const player=await readFile(path.join(root,"plugins/abc/src/minimal-player.js"),"utf8");
 const css=await readFile(path.join(root,"plugins/abc/src/NormalStyles.tid"),"utf8");
 assert.ok(player.includes("node.classList.add('huwabc-chord-overview-source')"));
 assert.ok(player.includes("'repertoire-audio-lyrics':JSON.stringify(recordingState.lyrics)"),
  "song sheet and mini recording must use the exact same resolved transcript");
 assert.ok(player.includes("'repertoire-audio-sync':JSON.stringify(recordingState.sync)"),
  "song sheet must read preserved sidecar T/Y marks");
 assert.ok(player.includes("node.setAttribute('aria-hidden','true')"));
 assert.ok(css.includes(".huwabc-minimal-paper>.huwabc-chord-overview-source"));
 assert.match(css,/position:absolute!important/);
 assert.ok(css.includes("height:1px!important"));
});


test("song sheet uses one canonical transcript, never copies phrases into chord bars",async()=>{
 const {svgDocument}=await import("./helpers/svg-test-dom.mjs");
 const source=await readFile(path.join(root,"plugins/abc/src/chord-overview.js"),"utf8");
 const chart={chords:[],measures:[1,2,3,4].map(number=>({number,chords:[{
  name:["E","B","A","E"][number-1],index:number-1,time:number-1,startChar:number*10
 }]}))};
 const recording={
  cues:raw=>JSON.parse(raw||"[]"),
  measureAtTime:(marks,time)=> {
   const a=[...marks].reverse().find(x=>x.time<=time);
   return a?a.measure:null;
  }
 };
 const mod={};runInNewContext(source,{exports:mod,require:name=>{
  if(name.endsWith("/chord-chart.js"))return {extract:()=>chart,atEvent:()=>0};
  if(name.endsWith("/mini-recording.js"))return recording;
  throw Error("Unexpected "+name);
 }});
 const words=[{start:0,end:3,text:"First lyric phrase"},{start:4,end:7,text:"Second lyric phrase"}];
 const fields={"repertoire-audio-lyrics":JSON.stringify(words),"abc-bars-per-line":"4"};
 const doc=svgDocument(),paper=doc.createElement("section");doc.body.appendChild(paper);
 const preview=mod.mount(paper,{ABC:{},source:"X:1\nK:E\nP:A\n\"E\"z4 | \"B\"z4 | \"A\"z4 | \"E\"z4 |",fields,barsPerLine:4});
 assert.ok(paper.querySelector(".huwabc-chord-overview-text-lines"),"unplaced transcript stays inside score");
 assert.equal(paper.querySelectorAll(".huwabc-chord-overview-bar").length,4);
 assert.equal(paper.querySelectorAll(".huwabc-song-lyrics-line").length,2,
  "show recording transcript even if legacy repertoire-sheet-format is absent");
 assert.ok(paper.querySelector(".huwabc-chord-overview-rhythm"),
  "separate expandable rhythm chart from lyrics");
 assert.equal(paper.querySelectorAll(".huwabc-chord-overview-lyricline").length,0,"no inaccurate bar assignment");
 preview.destroy();
 fields["repertoire-audio-sync"]=JSON.stringify([{time:0,measure:1},{time:4,measure:2},{time:8,measure:3}]);
 const aligned=mod.mount(paper,{ABC:{},source:"X:1\nK:E\nP:A\n\"E\"z4 | \"B\"z4 | \"A\"z4 | \"E\"z4 |",fields,barsPerLine:4});
 assert.equal(paper.querySelectorAll(".huwabc-song-lyrics-line").length,2);
 assert.equal(paper.querySelectorAll(".huwabc-chord-overview-lyricline").length,0,
  "never generate another lyric copy per bar");
 assert.ok(paper.querySelector('.huwabc-song-lyrics-line[data-lyric-line="1"]').textContent.includes("Second lyric phrase"));
 assert.ok(!paper.querySelector('.huwabc-chord-overview-bar[data-bar="2"]').textContent.includes("Second lyric phrase"),
   "chord bars contain only chords and beats");
 aligned.destroy();
});


test("part names, double bars and two volta endings remain visible in a combined chord sheet",async()=>{
 const src=await readFile(path.join(root,"plugins/abc/src/chord-overview.js"),"utf8");
 const chart={measures:Array.from({length:8},(_,i)=>({number:i+1,chords:[{name:i<4?"E":"B",index:i,startChar:i*15,time:i}]})),chords:[]};
 const m={};runInNewContext(src,{exports:m,require:name=>{
  if(name.endsWith("/chord-chart.js"))return {extract:()=>chart,atEvent:()=>0};
  if(name.endsWith("/mini-recording.js"))return {cues:()=>[],measureAtTime:()=>null};
  throw Error("Unexpected "+name);
 }});
 const abc=[
  "X:1","M:4/4","K:E",
  "P:Intro",
  "\"E\"z4 | \"A\"z4 | \"E\"z4 | \"B\"z4 ||",
  "P:Vers",
  "|: \"E\"z4 | \"B\"z4 |",
  "[1 \"A\"z4 :|",
  "[2 \"E\"z4 |]"
 ].join("\n");
 const info=m.describe({},abc,4,{});
 assert.deepEqual(Array.from(info.rows,x=>x.name),["Intro","Vers"]);
 assert.equal(info.rows[0].bars[3].double,true);
 assert.equal(info.rows[1].startRepeat,true);
 assert.equal(info.rows[1].bars[2].ending,"1");
 assert.equal(info.rows[1].bars[3].ending,"2");
 assert.equal(info.rows[1].bars[2].endRepeat,true);
 const {svgDocument}=await import("./helpers/svg-test-dom.mjs");
 const doc=svgDocument(),paper=doc.createElement("section");doc.body.appendChild(paper);
 const view=m.mount(paper,{source:abc,ABC:{},barsPerLine:4,fields:{}});
 assert.ok(paper.querySelector('.huwabc-chord-overview-volta'));
 assert.ok(paper.querySelector('.huwabc-chord-overview-internal-bar'));
 view.destroy();
});


test("singer-songwriter sheet puts chords over words and shows a compact slash chart on request",async()=>{
 const {svgDocument}=await import("./helpers/svg-test-dom.mjs");
 const source=await readFile(path.join(root,"plugins/abc/src/chord-overview.js"),"utf8");
 const songLines=[{start:0,end:4,text:"Ring the bell tonight"}];
 const measures=[{number:1,chords:[{name:"G",index:0,startChar:10}]},
  {number:2,chords:[{name:"D",index:1,startChar:24}]}];
 const module={};
 runInNewContext(source,{exports:module,require:name=>{
  if(name.endsWith("/chord-chart.js"))return {extract:()=>({measures,chords:[]}),atEvent:()=>0};
  if(name.endsWith("/mini-recording.js"))return {
   cues:()=>[],downbeatWordAnchors:(_marks,_lines)=>[{time:0.1,measure:1,lyricLine:0,lyricWord:0,word:"Ring",confirmed:true},
    {time:2.1,measure:2,lyricLine:0,lyricWord:2,word:"bell",confirmed:false}],
   measureAtTime:()=>null};
  throw Error("Unexpected module "+name);
 }});
 const doc=svgDocument(),paper=doc.createElement("section");doc.body.appendChild(paper);
 const fields={"repertoire-sheet-format":"lyrics","repertoire-audio-lyrics":JSON.stringify(songLines)};
 let wordTap=null;
 const result=module.mount(paper,{ABC:{},source:'X:1\nK:G\n"G"z4 | "D"z4 |',fields,barsPerLine:4,
  onWordTap:(line,word)=>{wordTap=[line,word];}});
 assert.equal(paper.querySelectorAll(".huwabc-song-lyrics-line").length,1);
 assert.equal(paper.querySelectorAll(".huwabc-song-view-button").length,0,
  "view buttons belong to the tiddler ⋯ menu, not the score");
 assert.deepEqual(Array.from(paper.querySelectorAll(".huwabc-song-chord"),n=>n.textContent),["G","D"]);
 result.setView("chords");
 assert.equal(paper.querySelector(".huwabc-song-lyrics").style.display,"none");
 assert.equal(paper.querySelector(".huwabc-chord-overview-rhythm").open,true);
 result.setView("lyrics");
 assert.equal(paper.querySelector(".huwabc-song-lyrics").style.display,"");
 assert.equal(paper.querySelector(".huwabc-chord-overview-rhythm").open,false);
 assert.equal(paper.querySelectorAll(".huwabc-song-chord--estimated").length,1);
 const words=paper.querySelectorAll(".huwabc-song-word");
 assert.equal(words.length,4);
 words[2].click();
 assert.deepEqual(wordTap,[0,2],"tapping word in the large score must reach mixer callback");
 assert.equal(words[2].getAttribute("role"),"button");

 assert.ok(paper.querySelector(".huwabc-chord-overview-rhythm"));
 assert.equal(paper.querySelectorAll(".huwabc-chord-overview-pulse").length,2);
 assert.equal(paper.querySelectorAll(".huwabc-chord-overview-pulse .huwabc-chord-overview-slash").length,8);
 assert.equal(paper.querySelectorAll(".huwabc-chord-overview-bar .huwabc-chord-overview-lyricline").length,0);
 result.refreshWords([]);
 assert.equal(paper.querySelectorAll(".huwabc-song-chord").length,2,
   "updating only text anchors does not rebuild audio or notation");
 result.destroy();
});

test("song presentation is selected in the Repertoire player menu",async()=>{
 const book=await readFile(path.join(root,"plugins/repertoire/src/book-widget.js"),"utf8");
 const player=await readFile(path.join(root,"plugins/abc/src/minimal-player.js"),"utf8");
 assert.match(book,/huwrep-book-song-view/);
 assert.match(book,/Sangtekst \+ akkorder/);
 assert.match(book,/Akkordoverblik/);
 assert.match(book,/Noder · ABC/);
 assert.match(book,/setSongView\(songView.value\)/);
 assert.match(player,/setSongView:function\(mode\)/);
});

test("unsynced user-recording lyrics display separately when the recording has no timestamps",async()=>{
 const source=await readFile(path.join(root,"plugins/abc/src/chord-overview.js"),"utf8");
 const mod={};runInNewContext(source,{exports:mod,require:name=>{
  if(name.endsWith("/chord-chart.js"))return {extract:()=>({measures:[{number:1,chords:[{name:"G",index:0}]}],chords:[]}),atEvent:()=>0};
  if(name.endsWith("/mini-recording.js"))return {cues:()=>[],downbeatWordAnchors:()=>[],measureAtTime:()=>null};
  throw Error(name);
 }});
 const {svgDocument}=await import("./helpers/svg-test-dom.mjs");
 const doc=svgDocument(),host=doc.createElement("section");doc.body.appendChild(host);
 const fields={"repertoire-lyrics-draft":JSON.stringify(["First recognized line","Second recognized line"]),
  "repertoire-sheet-format":"chords"};
 const view=mod.mount(host,{ABC:{},source:'X:1\\nK:G\\n"G"z4 |',fields});
 assert.equal(host.querySelectorAll(".huwabc-song-lyrics-line").length,2);
 assert.ok(host.querySelector(".huwabc-song-lyrics").textContent.includes("Second recognized line"));
 assert.ok(host.querySelector(".huwabc-song-lyrics").textContent.includes("ufuldstændigt"));
 assert.equal(host.querySelectorAll(".huwabc-song-chord").length,0,"no invented word-to-chord placements");
 assert.equal(host.querySelectorAll(".huwabc-chord-overview-lyricline").length,0);
 view.destroy();
});

// The bass chart was squeezed into the column for part names in every wiki but
// the Music edition, which alone had the styles for it.
test("ABC Musik itself brings the styles for the bass chart",async()=>{
 const plugin=JSON.parse(await readFile(path.join(root,"plugins/abc/dist/plugin.json"),"utf8")),sheet=JSON.parse(plugin.text).tiddlers["$:/plugins/huwiki/abc/chord-sheets.css"];
 assert.equal(sheet.tags,"$:/tags/Stylesheet");assert.equal(sheet.type,"text/css");
 assert.match(sheet.text,/\.huwabc-bass-chart \.huwabc-chord-overview-row\{display:block;width:100%/);
 assert.match(sheet.text,/\.huwabc-chord-overview-row:not\(:has\(>\.huwabc-chord-overview-part\)\)/);
});
