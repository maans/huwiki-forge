import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {patchHairpins} from '../scripts/abcjs-hairpin-patch.mjs';

const plugin=JSON.parse(await readFile(new URL('../plugins/abc/dist/plugin.json',import.meta.url),'utf8'));
const vendor=JSON.parse(plugin.text).tiddlers['$:/plugins/huwiki/abc/vendor/abcjs.js'].text;
const patched=patchHairpins(vendor);

// Exercise the patched vendor modules with already laid-out note/rest/bar objects.
// The browser smoke tests separately exercise the actual score and SVG layout.
function moduleFactory(id,next){
 const start=patched.indexOf(','+id+':function(')+String(id).length+2;
 const end=patched.indexOf(','+next+':function(',start);
 assert.ok(start>10&&end>start);
 return new Function('return ('+patched.slice(start,end)+')')();
}
const hairpin={};
moduleFactory(6891,3185)(hairpin);
const decoration={};
moduleFactory(8677,1409)(decoration,{},key=>key===6891?hairpin.exports:class {});
const renderer={};
moduleFactory(3245,1547)(renderer,{},key=>({
 6764:(_format,...coordinates)=>coordinates,
 6454:(_renderer,svg)=>svg.path,
 7199:number=>number
})[key]);
function graphic(el,x,type=el){return {x,type,abcelem:{el_type:el}};}
function voice(...positions){return {children:positions,w:800,otherchildren:[],addOther(e){this.otherchildren.push(e);}};}
function engrave(markMaker,line,element,mark){
 markMaker.dynamicDecoration(line,[mark],element,'below');
}
function coordinates(segment){
 segment.pitch=0;
 return renderer.exports({calcY:()=>0,controller:{classes:{generate:()=>''}}},segment,{wrapSvgEl:()=>{}})[0];
}
test('a hairpin closing on the downbeat does not extend into the instrument names',()=>{
 const marker=new decoration.exports();
 marker.huwHairpins={};
 const start=graphic('note',220),first=voice(start,graphic('bar',650)),end=graphic('note',246);
 const next=voice(graphic('clef',150),end,graphic('bar',700));
 engrave(marker,first,start,'crescendo(');
 marker.endLine(first);
 engrave(marker,next,end,'crescendo)');
 marker.endLine(next);
 assert.deepEqual(coordinates(first.otherchildren[0]),[220,8,650,4,220,8,650,12]);
 assert.equal(coordinates(next.otherchildren[0]),undefined);
 assert.equal(next.otherchildren.length,1);
});
test('a long diminuendo carries its aperture across a whole middle line and a leading rest',()=>{
 const marker=new decoration.exports();
 marker.huwHairpins={};
 const start=graphic('note',400),first=voice(start,graphic('bar',600));
 const middle=voice(graphic('key',45),graphic('note',100),graphic('bar',350));
 const rest=graphic('note',140,'rest'),end=graphic('note',190),last=voice(graphic('clef',40),rest,end);
 engrave(marker,first,start,'diminuendo(');marker.endLine(first);
 marker.endLine(middle);
 engrave(marker,last,end,'diminuendo)');marker.endLine(last);
 const spans=[first,middle,last].map(line=>coordinates(line.otherchildren[0]));
 assert.deepEqual(spans.map(p=>[p[0],p[2]]),[[400,600],[100,350],[140,190]]);
 assert.equal(spans[0][1],4);assert.equal(spans[2][3],8);
 assert.equal(spans[0][3],spans[1][1]);assert.equal(spans[1][3],spans[2][1]);
 assert.ok(spans.every(p=>p[1]<p[3]));
});
test('a join at the same note and an independent second voice keep distinct spans',()=>{
 const marker=new decoration.exports();
 const top={},bottom={};
 const a=graphic('note',100),b=graphic('note',200),c=graphic('note',300),line=voice(a,b,c);
 marker.huwHairpins=top;
 engrave(marker,line,a,'crescendo(');marker.dynamicDecoration(line,['crescendo)','diminuendo('],b,'below');
 engrave(marker,line,c,'diminuendo)');marker.endLine(line);
 marker.huwHairpins=bottom;
 const lower=voice(a,b,c);marker.endLine(lower);
 assert.equal(lower.otherchildren.length,0);
 assert.deepEqual(line.otherchildren.map(coordinates),[
  [100,8,200,4,100,8,200,12],[200,4,300,8,200,12,300,8]
 ]);
});
test('building the bundled vendor again leaves the same hairpin code',()=>{
 assert.equal(patchHairpins(patched),patched);
 assert.throws(()=>patchHairpins('unknown vendor'),/Unrecognized/);
});
test('a courtesy copy of the next measure cannot close the real voice’s open span',()=>{
 const marker=new decoration.exports(),active={};marker.huwHairpins=active;
 const a=graphic('note',120),b=graphic('bar',440),line=voice(a,b);
 engrave(marker,line,a,'crescendo(');
 marker.huwBeginHint(line);
 const preview=graphic('note',500);line.children.push(preview,graphic('bar',640));
 engrave(marker,line,preview,'crescendo)');marker.endLine(line);
 assert.deepEqual(coordinates(line.otherchildren[0]).filter((_,i)=>!(i%2)),[120,440,120,440]);
 assert.equal(coordinates(line.otherchildren[1]),undefined);
 marker.huwFirstChild=0;marker.huwHairpins=active;
 const rest=graphic('note',120,'rest'),end=graphic('note',260),next=voice(rest,end);
 engrave(marker,next,end,'crescendo)');
 assert.equal(next.otherchildren[0].huwSpan,line.otherchildren[0].huwSpan);
 assert.deepEqual(coordinates(next.otherchildren[0]).filter((_,i)=>!(i%2)),[120,260,120,260]);
});
