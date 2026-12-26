import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const dir=new URL('../plugins/repertoire/',import.meta.url);
const read=name=>fs.readFileSync(new URL(name,dir),'utf8');
function runtime(fields=[]){
 const rows=new Map(fields.map(f=>[f.title,{fields:f}]));
 function Tiddler(...args){this.fields=Object.assign({},...args.map(x=>x.fields||x));}
 const wiki={allTitles:()=>Array.from(rows.keys()),getTiddler:n=>rows.get(n),getTiddlerText:(n,d)=>rows.get(n)?.fields.text??d,addTiddler:t=>rows.set(t.fields.title,t)};
 const modules={};function Widget(){}
 function load(name){if(modules[name])return modules[name];let exports={};modules[name]=exports;vm.runInNewContext(read('src/'+name),{exports,$tw:{Tiddler},require:path=>path.includes('/widgets/widget')?{widget:Widget}:path.includes('/repertoire/')?load(path.split('/').pop()):{}});return exports;}
 return {wiki,load,model:load('model.js')};
}
const link=id=>'https://drive.google.com/file/d/'+id+'/view';
const original='original_video_fixture_123', mp4='optimized_video_fixture_123';
test('repertoire media catalogues discover songs, retained original and MP4 metadata, plus alternative recordings',()=>{
 const {wiki,model,load}=runtime([{title:'Song',tags:['RepertoireMelodi'],'repertoire-audio':link('audio_fixture_123'),'repertoire-audio-versions':JSON.stringify([{title:'Alternate',url:link('alternate_audio_123')}])}]);
 model.setDriveVideos(wiki,'Song','Rehearsal | '+link(original)+' | '+link(mp4)+'?resourcekey=key_12 | 9/16 | 60');
 const view=model.availableViews(wiki,'Song').find(v=>v.role==='rehearsal-video-'+original);
 assert.equal(view.recording.id,original);assert.equal(view.recording.mp4Id,mp4);assert.equal(view.recording.aspect,'9/16');
 const video=load('video-gallery.js').catalogue(wiki)[0];assert.equal(video.mp4,mp4);assert.equal(video.key,'key_12');assert.equal(video.duration,60);
 assert.equal(load('jukebox.js').catalogue(wiki)[0].versions.length,2);
 model.setDriveVideos(wiki,'Song','Renamed | '+link(original));assert.equal(model.driveVideos(wiki,'Song')[0].mp4Id,mp4);
 assert.throws(()=>model.setDriveVideos(wiki,'Song','Bad | '+link(original)+' | https://example.com/x'));
 model.setDriveVideos(wiki,'Song','Original | '+link(original)+' |  | 16/9 | 61');assert.equal(model.availableViews(wiki,'Song').find(v=>v.role==='rehearsal-video-'+original).recording.mp4Id,original);
});
function mock(size=100,mime='video/mp4'){
 let requests=[],granted=true,configCalls=0,blob={size};
 const win={URL:{createObjectURL(){}},fetch:async(url,options)=>{
  requests.push({url,options});if(!granted)return {ok:false,status:403};
  return url.includes('fields=')?{ok:true,json:async()=>({size:String(size),mimeType:mime})}:{ok:true,blob:async()=>blob};
 },google:{script:{run:{withSuccessHandler(fn){this.fn=fn;return this;},withFailureHandler(){return this;},dockPickerConfig(){configCalls++;this.fn({oauthToken:'secret-fixture'});}}}}};
 return {win,requests,blob,deny(){granted=false;},get configCalls(){return configCalls;}};
}
test('Drive prefetch coalesces requests, verifies media type/size, uses private session cache and never places token in URL',async()=>{
 const Media=runtime().load('drive-media.js'),m=mock();
 const a=Media.fetchVideo(m.win,mp4,'key_12'),b=Media.fetchVideo(m.win,mp4,'key_12');
 assert.equal(a,b);assert.equal(await a,m.blob);assert.equal(Media.get(m.win,mp4),m.blob);
 assert.equal(await Media.fetchVideo(m.win,mp4),m.blob);assert.equal(m.requests.length,2);
 for(const r of m.requests){assert(!r.url.includes('secret-fixture'));assert.equal(r.options.cache,'no-store');assert.equal(r.options.headers.Authorization,'Bearer secret-fixture');assert.equal(r.options.headers['X-Goog-Drive-Resource-Keys'],mp4+'/key_12');}
 const large=mock(65*1024*1024);await assert.rejects(Media.fetchVideo(large.win,mp4),e=>e.external===true);assert.equal(large.requests.length,1);
 const movie=mock(100,'video/quicktime');await assert.rejects(Media.fetchVideo(movie.win,mp4),e=>e.external===true);assert.equal(movie.requests.length,1);
 const denied=mock();denied.deny();await assert.rejects(Media.fetchVideo(denied.win,mp4),e=>e.grant===true);
 assert.equal(Media.has(denied.win,mp4),false);
});
test('video cache is bounded and scoped to each page',async()=>{
 const Media=runtime().load('drive-media.js'),m=mock(60*1024*1024);
 const ids=['small_video_fixture_1','small_video_fixture_2','small_video_fixture_3'];
 for(const id of ids)await Media.fetchVideo(m.win,id);
 assert.equal(Media.has(m.win,ids[0]),false);assert.equal(Media.has(m.win,ids[1]),true);assert.equal(Media.has(m.win,ids[2]),true);
 assert.equal(Media.has(mock().win,ids[2]),false);
});
test('new media pages and modules are part of the generated plugin and omit private fixtures',()=>{
 const p=JSON.parse(read('dist/plugin.json')),d=JSON.parse(p.text).tiddlers;
 for(const n of ['drive-media.js','video-gallery.js','jukebox.js','retro-sound.js','recording-player.js'])assert.equal(d['$:/plugins/huwiki/repertoire/'+n].text,read('src/'+n));
 assert.match(d['Repertoire – Jukebox'].text,/<\$huwiki-repertoire-jukebox\/>/);
 assert.match(d['Repertoire – Videoer'].text,/<\$huwiki-repertoire-video-gallery\/>/);
 for(const n of ['video-gallery.js','jukebox.js','retro-sound.js'])assert.doesNotMatch(read('src/'+n),/George Work|Olav Von Guitar|Tranum|\$:\/gw\//);
});

test('modal stays centered within the visible viewport rather than the wiki scroll position',()=>{
 const css=read('src/styles.css');
 assert.match(css,/\.picker-dialog\{position:fixed!important;top:50%!important;left:50%!important/);
 assert.match(css,/max-height:calc\(100dvh - 24px\)!important/);
 assert.match(read('src/drive-media.js'),/PickerBuilder\(\)\.setSize/);
});

test('practice videos use the browser controls directly, without a separate toggle button',()=>{
 const source=read('src/video-gallery.js');
 assert.match(source,/ {4}video\.controls=true;/);
 assert.doesNotMatch(source,/(?:Vis|Skjul) betjening|showControls|card\.controls|old\.controls/);
});
