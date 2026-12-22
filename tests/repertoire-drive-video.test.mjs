import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const dir=new URL('../plugins/repertoire/',import.meta.url);
const read=name=>fs.readFileSync(new URL(name,dir),'utf8');
function runtime(fields){
 const data=Object.fromEntries(fields.map(f=>[f.title,{fields:f}]));
 function Tiddler(...args){this.fields=Object.assign({},...args.map(x=>x.fields||x));}
 const wiki={getTiddler:n=>data[n],getTiddlerText:(n,d)=>data[n]?.fields.text??d,allTitles:()=>Object.keys(data),getTiddlerList:(n,k)=>data[n]?.fields[k]||[],addTiddler:t=>data[t.fields.title]=t};
 const modules={};
 function load(name){const exports={};vm.runInNewContext(read('src/'+name),{exports,require:()=>{throw Error('optional ABC dependency')},$tw:{Tiddler}});return exports;}
 return {wiki,model:load('model.js'),player:load('recording-player.js')};
}
const song={title:'Example', 'abc-source':'X:1\nK:C\nC D E F|', 'repertoire-audio':'https://drive.google.com/file/d/audio_test_12345/view','repertoire-youtube':'https://www.youtube.com/watch?v=abcdefghijk'};
const item={title:'Item','repertoire-kind':'orchestra-item','music-title':'Example'};
const set={title:'Set','repertoire-kind':'setlist',list:['Item']};
test('Drive videos add distinct song views without replacing audio, ABC or YouTube',()=>{
 const {wiki,model,player}=runtime([song,item,set]);
 const before=JSON.stringify(model.availableViews(wiki,'Example'));
 model.setDriveVideos(wiki,'Example','Live take | https://drive.google.com/file/d/video_test_12345/view?resourcekey=abc123\nIntro | https://drive.google.com/file/d/intro_test_12345/preview');
 const added=model.availableViews(wiki,'Example');
 const clips=added.filter(v=>v.role.startsWith('rehearsal-video-'));
 assert.equal(clips.length,2);
 assert.equal(JSON.stringify(added.filter(v=>!v.role.startsWith('rehearsal-video-'))),before);
 assert.equal(clips[0].recording.src,'https://drive.google.com/file/d/video_test_12345/preview?resourcekey=abc123');
 assert.equal(clips[1].label,'Intro');
 for(const clip of clips){
  model.setReadingPresentation(wiki,'Set','Item',clip.role);
  assert.equal(model.presentation(wiki,'Set','Item').recording.id,clip.recording.id);
  const elements=[];
  const doc={createElement(tag){const n={tag,style:{},children:[],attributes:{},setAttribute(k,v){this.attributes[k]=v},appendChild(c){this.children.push(c)},remove(){this.removed=true}};elements.push(n);return n}};
  const host={ownerDocument:doc,appendChild(c){this.child=c}};
  const mounted=player.mount(host,{title:'Example',recording:clip.recording});
  const iframe=elements.find(n=>n.tag==='iframe');
  assert.equal(iframe.src,clip.recording.src);
  assert.equal(iframe.attributes.allowfullscreen,'');
  mounted.destroy();assert.equal(iframe.src,'about:blank');
 }
 assert.throws(()=>model.setDriveVideos(wiki,'Example','https://example.com/video'));
 assert.throws(()=>model.setDriveVideos(wiki,'Example','https://drive.google.com/file/d/video_test_12345/view\nhttps://drive.google.com/file/d/video_test_12345/preview'));
 assert.equal(model.driveVideos(wiki,'Example').length,2);
 model.setDriveVideos(wiki,'Example','');
 assert.equal(model.driveVideos(wiki,'Example').length,0);
});
test('packaged plugin matches source modules and declared version',()=>{
 const p=JSON.parse(read('dist/plugin.json')),data=JSON.parse(p.text);
 for(const name of ['model.js','book-widget.js','recording-player.js'])assert.equal(data.tiddlers['$:/plugins/huwiki/repertoire/'+name].text,read('src/'+name));
 assert.equal(p.version,JSON.parse(read('plugin-info.json')).version);
});
test('wrapped toolbar popups remain inside narrow visible panes',()=>{
 const source=read('src/book-widget.js'),context={};
 const start=source.indexOf('function popupPlacement('),end=source.indexOf('function bindBookPopup(',start);
 vm.runInNewContext(source.slice(start,end),context);
 const viewport={left:0,right:680,top:0,bottom:750},host={left:0,right:680,top:0,bottom:750};
 for(const anchor of [{left:90,right:130,top:70,bottom:110},{left:630,right:668,top:60,bottom:98},{left:10,right:48,top:685,bottom:725}]){
  const p=context.popupPlacement(anchor,host,viewport,370,'right',460);
  assert(p.left+anchor.left>=6);assert(p.left+anchor.left+p.width<=674);
  assert(p.maxHeight<=750);if(anchor.top===685)assert(p.up);
 }
 // Also clamp a squeezed/zoomed pane, including horizontal viewport offset.
 const small={left:110,right:360,top:50,bottom:500};
 const anchor={left:140,right:180,top:66,bottom:106};
 const p=context.popupPlacement(anchor,host,small,388,'left',520);
 assert(p.left+anchor.left>=116);assert(p.left+anchor.left+p.width<=354);
 assert(p.maxHeight<=388);
});
