// Opens the real demo page with the AudioSuite edition in an installed Chrome.
// CHROME=/path/to/chrome node scripts/audiosuite-edition-browser-smoke.mjs [folder for pictures]
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url)),pictures=process.argv[2];
const types={'.html':'text/html;charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 let path=decodeURIComponent(new URL(req.url,'http://x').pathname);if(path.endsWith('/'))path+='index.html';
 try{const body=await readFile(join(root,normalize(path)));res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(body);}catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port,truth=JSON.parse(await readFile(join(root,'plugins/audiosuite-examples/src/truth.json'),'utf8'));
const dir=await mkdtemp(join(tmpdir(),'forge-edition-'));
// What the microphone hears: a scale of half-second notes, over and over.
async function tone(){
 const rate=48000,pitches=[60,62,64,65,67,65,64,62],n=rate*4,b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++){const k=Math.floor(i/rate*2),t=i/rate-k/2,f=440*2**((pitches[k]-69)/12);b.writeInt16LE(Math.round(9000*Math.min(1,t/.01)*Math.min(1,(.5-t)/.04)*(Math.sin(2*Math.PI*f*t)+.4*Math.sin(4*Math.PI*f*t))),44+i*2);}
 const file=join(dir,'mic.wav');await writeFile(file,b);return file;
}
const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+await tone()]});

const near=(a,b,by,text)=>assert.ok(Math.abs(a-b)<=by,`${text||''} ${a} should be near ${b}`);
try{
 for(const [lang,width] of [['da',1280],['en',390]]){
  const da=lang==='da',page=await browser.newPage({viewport:{width,height:1000}}),errors=[],outside=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  // A stand-in for YouTube's player, with the same commands and its coarse clock.
  await page.context().route('https://www.youtube.com/**',r=>r.fulfill({contentType:r.request().url().endsWith('iframe_api')?'text/javascript':'text/html',body:r.request().url().endsWith('iframe_api')?`window.YT={Player:function(frame,o){
   let state=5,at=0,since=0,rate=1;const now=()=>performance.now()/1000,real=()=>state===1?at+(now()-since)*rate:at,set=s=>{at=real();since=now();state=s;setTimeout(()=>o.events.onStateChange({data:s,target:me}));};
   const me=window.fakeTube={playVideo:()=>set(1),pauseVideo:()=>set(2),seekTo:t=>{at=t;since=now();},getCurrentTime:()=>Math.floor(real()*4)/4,getDuration:()=>60,getAvailablePlaybackRates:()=>[.25,.5,.75,1,1.5,2],setPlaybackRate:r=>{at=real();since=now();rate=r;setTimeout(()=>o.events.onPlaybackRateChange({data:r}));},destroy:()=>{window.fakeTube.gone=true;},real};
   setTimeout(()=>o.events.onReady({target:me}));return me;}};window.onYouTubeIframeAPIReady();`:'<p>video</p>'}));
  await page.route(u=>!['127.0.0.1','www.youtube.com'].includes(u.hostname)&&/^https?:/.test(u.protocol),r=>{outside.push(r.request().url());return r.abort();});
  await page.goto(base+'/demo/?edition=audiosuite&lang='+lang);
  const wiki=page.frameLocator('#wiki');
  await wiki.locator('.forge-score-bar').first().waitFor({timeout:45000});
  const frame=page.frames().find(f=>f.url().startsWith('blob:'));
  // The front page of the edition and AudioSuite's own tools: player with notes, one passage, sound buttons.
  {
   const show=async title=>{await frame.evaluate(t=>$tw.wiki.addTiddler({title:'$:/StoryList',list:$tw.utils.stringifyList([t])}),title);const c=wiki.locator(`[data-tiddler-title="${title}"]`);await c.waitFor();await page.waitForTimeout(400);return c;},before=await frame.evaluate(()=>$tw.wiki.getTiddlerText('$:/StoryList')||$tw.utils.stringifyList($tw.wiki.getTiddlerList('$:/StoryList')));
   const missing=await frame.evaluate(()=>$tw.wiki.filterTiddlers('[[Start]links[]]').filter(t=>!/^https:/.test(t)&&!$tw.wiki.tiddlerExists(t)&&!$tw.wiki.isShadowTiddler(t)));assert.deepEqual(missing,[]);
   let c=await show('Lyt og skriv noter');await c.getByText('00:07.035').click();
   await frame.waitForFunction(()=>[...document.querySelectorAll('audio')].some(a=>!a.paused&&a.currentTime>7&&a.currentTime<9));
   await c.getByRole('button',{name:/Capture Note/}).click();await wiki.locator('[contenteditable=true]:visible,textarea:visible').first().fill('Ny note');await page.keyboard.press('Control+Enter');
   await frame.waitForFunction(()=>$tw.wiki.filterTiddlers('[all[tiddlers]prefix[$:/annotations/]]').some(t=>$tw.wiki.getTiddlerText(t)==='Ny note'));
   await frame.evaluate(()=>{for(const a of document.querySelectorAll('audio'))a.pause();for(const t of $tw.wiki.filterTiddlers('[all[tiddlers]prefix[$:/annotations/]]'))if($tw.wiki.getTiddlerText(t)==='Ny note')$tw.wiki.deleteTiddler(t);});
   c=await show('Et udsnit');await c.getByText('00:10.111 → 00:15.166').waitFor();
   c=await show('Lydknapper');await frame.evaluate(()=>{window.played=[];const play=HTMLMediaElement.prototype.play;window.undoPlay=()=>{HTMLMediaElement.prototype.play=play;};HTMLMediaElement.prototype.play=function(){window.played.push(this);return play.call(this);};});
   await c.getByRole('button',{name:'▶ A'}).click();await frame.waitForFunction(()=>window.played.some(a=>!a.paused&&a.currentTime>10&&a.currentTime<12));
   await frame.evaluate(()=>{window.played.forEach(a=>a.pause());window.undoPlay();});
   assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await frame.evaluate(b=>$tw.wiki.addTiddler({title:'$:/StoryList',list:b}),before);
  }
  // Everything that can be changed is behind the tiddler's own pencil.
  const pencil=async title=>{await putDown();await page.waitForTimeout(150);await frame.evaluate(t=>{const d="Draft of '"+t+"'";$tw.wiki.addTiddler(new $tw.Tiddler($tw.wiki.getTiddler(t),{title:d,'draft.of':t,'draft.title':t}));$tw.wiki.addTiddler({title:'$:/StoryList',list:$tw.utils.stringifyList([d])});},title);const e=wiki.locator(`.tc-tiddler-edit-frame[data-tiddler-title="Draft of '${title}'"] .forge-score`);await e.first().waitFor();return e;};
  const putDown=()=>frame.evaluate(()=>{$tw.wiki.addTiddler({title:'$:/StoryList',list:'Start'});for(const t of $tw.wiki.filterTiddlers('[has[draft.of]]'))$tw.wiki.deleteTiddler(t);});
  const open=async title=>{await frame.evaluate(t=>{$tw.wiki.addTiddler({title:'$:/StoryList',list:$tw.utils.stringifyList([t])});},title);const s=wiki.locator(`[data-tiddler-title="${title}"] .forge-score`);await s.locator('.forge-score-bar').first().waitFor();await frame.waitForFunction(()=>document.querySelector('.forge-score audio,.forge-score video')?.duration>1);return s;};
  const fields=title=>frame.evaluate(t=>({...$tw.wiki.getTiddler(t)?.fields}),title);
  const player=()=>frame.evaluate(()=>{const a=document.querySelector('.forge-score audio');return {time:a.currentTime,paused:a.paused,rate:a.playbackRate,count:document.querySelectorAll('.forge-score audio').length};});
  const bar=(s,n)=>s.locator(`.forge-score-bar[data-measure="${n}"]`);
  const tap=(s,n)=>bar(s,n).click({position:{x:14,y:45}}); // in the notation, above the waveform
  const picture=async name=>{if(pictures)await page.screenshot({path:join(pictures,name+'-'+lang+'.png')});};

  // Click a bar: the recording starts there and the score follows.
  let s=await open('Mester Jakob');
  assert.equal(await s.locator('.forge-score-bar').count(),8);
  const t=truth['mester-jakob'];
  await tap(s,3);
  let p=await player();assert.equal(p.paused,false);near(p.time,t[2].time,.35,'click bar 3');
  const moved=await frame.evaluate(()=>new Promise(done=>{const four=document.querySelector('.forge-score-bar[data-measure="4"]');new MutationObserver((_,o)=>{if(four.classList.contains('forge-score-now')){o.disconnect();done(document.querySelector('.forge-score audio').currentTime);}}).observe(four,{attributes:true});}));
  near(moved,t[3].time,.08,'follows to bar 4');
  await picture('playing');
  await s.locator('.forge-score-play').click();assert.equal((await player()).paused,true);
  // Drag two bars, loop them at half speed.
  await bar(s,5).scrollIntoViewIfNeeded();
  const a=await bar(s,5).boundingBox(),b=await bar(s,6).boundingBox();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});await page.mouse.up();
  let f=await fields('Mester Jakob');near(Number(f['start-seconds']),t[4].time,.01);near(Number(f['end-seconds']),t[6].time,.01);
  assert.equal(await s.locator('.forge-score-chosen').count(),2);
  assert.match(await s.locator('.forge-score-status').innerText(),da?/Valgt: takt 5–6/:/Selected: bar 5–6/);
  await s.getByRole('button',{name:da?'🔁 Gentag':'🔁 Loop'}).first().click();
  await s.locator('.forge-score-speed select').selectOption('0.5');assert.equal((await player()).rate,.5);
  await frame.evaluate(end=>{document.querySelector('.forge-score audio').currentTime=end-.15;},t[6].time);
  await frame.waitForFunction(x=>{const a=document.querySelector('.forge-score audio');return !a.paused&&a.currentTime>=x-.02&&a.currentTime<x+.8;},t[4].time);
  await picture('loop');
  // Without loop a passage stops at its end.
  await s.locator('.forge-score-speed select').selectOption('1');
  await s.getByRole('button',{name:da?'🔁 Gentag':'🔁 Loop'}).first().click();
  await frame.evaluate(()=>document.querySelector('.forge-score audio').pause());
  await s.locator('.forge-score-play').click();
  await frame.evaluate(end=>{document.querySelector('.forge-score audio').currentTime=end-.2;},t[6].time);
  await frame.waitForFunction(()=>document.querySelector('.forge-score audio').paused);near((await player()).time,t[6].time,.1,'stops at the end');
  // A passage changed in the waveform is shown in the score.
  await frame.evaluate(([x,y])=>$tw.wiki.addTiddler(new $tw.Tiddler($tw.wiki.getTiddler('Mester Jakob'),{'start-seconds':String(x),'end-seconds':String(y)})),[t[0].time,t[1].time+.1]);
  await frame.waitForFunction(()=>document.querySelectorAll('.forge-score-chosen').length===1&&document.querySelector('.forge-score-chosen').dataset.measure==='1');
  await s.getByRole('button',{name:da?'Hele stykket':'Whole piece'}).click();
  f=await fields('Mester Jakob');assert.equal(f['start-seconds'],undefined);assert.equal(f['end-timecode'],undefined);
  // The waveform's own playback also moves the score, one sound at a time.
  await bar(s,2).focus();await page.keyboard.press('Enter');
  assert.equal((await player()).paused,false);
  await s.locator('.forge-score-fine summary').click();await s.locator('.AudioSuite-waveform-editor__play').click();assert.equal((await player()).paused,true);
  await s.locator('.forge-score-bar.forge-score-now[data-measure="2"]').waitFor();
  // Closing the note stops the sound.
  await s.locator('.forge-score-play').click();
  await frame.evaluate(()=>{window.oldAudio=document.querySelector('.forge-score audio');$tw.wiki.addTiddler({title:'$:/StoryList',list:'Start'});});
  await frame.waitForFunction(()=>window.oldAudio.paused&&!document.querySelector('.forge-score'));

  // Repeats: the same written bar is played twice.
  s=await open('Øvevals');const v=truth.oevevals;
  await tap(s,2);near((await player()).time,v[1].time,.35,'first time');
  await tap(s,2);near((await player()).time,v[5].time,.35,'second time');
  assert.match(await s.locator('.forge-score-status').innerText(),da?/2\. gang/:/time 2/);
  await picture('repeat');await s.locator('.forge-score-play').click();

  // Find the bars, undo, correct one bar by hand.
  s=await open('Riff i A');const r=truth['riff-i-a'],sync='$:/huwiki/abc/recording-sync/Riff%20i%20A';
  assert.match(await s.locator('.forge-score-status').innerText(),da?/anslået/:/estimated/);
  await s.locator('.forge-score-adjust summary').first().click();
  await frame.waitForFunction(()=>Object.values($tw.modules.execute('$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/audio-cache.js').waveformCache).some(x=>x.audioBuffer));
  await s.locator('.forge-score-find').click();
  await s.locator('.forge-score-message').filter({hasText:da?'Alle 8 takter er placeret':'All 8 bars are placed'}).waitFor();
  let marks=JSON.parse((await fields(sync))['repertoire-audio-sync']);
  marks.forEach((m,i)=>near(m.time,r[i].time,.04,'found bar '+(i+1)));
  await picture('found');
  await tap(s,4);await s.locator('.forge-score-play').click();
  await frame.evaluate(x=>{document.querySelector('.forge-score audio').currentTime=x;},r[3].time+.25);
  await s.getByRole('button',{name:da?'Takt 4 begynder nu':'Bar 4 begins now'}).click();
  marks=JSON.parse((await fields(sync))['repertoire-audio-sync']);assert.equal(marks.length,8);near(marks[3].time,r[3].time+.25,.002);
  await s.getByRole('button',{name:da?'Fortryd':'Undo'}).click();
  marks=JSON.parse((await fields(sync))['repertoire-audio-sync']);near(marks[3].time,r[3].time,.04);
  assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'fits the screen');

  // One moment is one vertical line: note, waveform, pitch curve and cursor.
  s=await open('Bøjede toner');
  await frame.waitForFunction(()=>document.querySelectorAll('.forge-score-lanes').length>1);
  const lined=await frame.evaluate(async times=>{
   const root=document.querySelector('.forge-score'),audio=root.querySelector('audio'),out=[];
   for(const [measure,time] of times){
    audio.currentTime=time+.01;await new Promise(d=>audio.addEventListener('seeked',()=>setTimeout(d,60),{once:true}));
    const cursor=[...root.querySelectorAll('.forge-score-cursor')].filter(c=>!c.hidden),note=root.querySelector('.forge-score-sounding .abcjs-notehead');
    out.push([measure,cursor.length,cursor[0].getBoundingClientRect().left-note.getBoundingClientRect().left]);
   }
   return out;
  },truth['boejede-toner'].map(m=>[m.measure,m.time]));
  assert.equal(lined.length,8);for(const [m,count,distance] of lined){assert.equal(count,1);assert.ok(Math.abs(distance)<6,`bar ${m}: cursor is ${distance}px from its note`);}
  // The lanes contain drawings, and the pitch lane fills in by itself.
  await frame.waitForFunction(()=>{const c=document.querySelector('.forge-score-lanes'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<60&&d[i+1]>70&&d[i+1]<130&&d[i+2]>180)n++;return n>300;});
  await picture('overview');
  // A click in the waveform starts at that exact place. Notes can be played too.
  const lane=await s.locator('.forge-score-lanes').first().boundingBox(),first=await bar(s,1).boundingBox();
  await bar(s,1).click({position:{x:first.width*.6,y:lane.y-first.y+20}});
  p=await player();assert.equal(p.paused,false);assert.ok(p.time>truth['boejede-toner'][0].time+.5&&p.time<truth['boejede-toner'][1].time+.2,'inside bar 1: '+p.time);
  await s.locator('[data-listen="notes"]').click();assert.equal(await frame.evaluate(()=>document.querySelector('.forge-score audio').muted),true);
  await s.locator('[data-listen="both"]').click();assert.equal(await frame.evaluate(()=>document.querySelector('.forge-score audio').muted),false);
  await s.locator('[data-listen="recording"]').click();await s.locator('.forge-score-play').click();
  await s.getByRole('button',{name:da?'Næste takt':'Next bar'}).click();near((await player()).time,truth['boejede-toner'][1].time,.05,'next bar');
  const before=(await s.locator('.forge-score-system').count());
  for(let i=0;i<3;i++)await s.getByRole('button',{name:da?'Større noder':'Larger notes'}).click();
  assert.ok(await s.locator('.forge-score-system').count()>=before);assert.equal(await s.locator('.forge-score-bar').count(),8);
  for(let i=0;i<3;i++)await s.getByRole('button',{name:da?'Mindre noder':'Smaller notes'}).click();
  for(const name of ['sound','pitch'])await s.locator(`[data-view="${name}"]`).uncheck();
  assert.equal(await s.locator('.forge-score-lanes:visible').count(),0);
  for(const name of ['sound','pitch','loud'])await s.locator(`[data-view="${name}"]`).check();
  await s.locator('.forge-score-look button').last().click();
  await frame.waitForFunction(()=>Math.abs(document.querySelector('.forge-score').getBoundingClientRect().width-innerWidth)<20);
  await page.waitForTimeout(300);await picture('large');await page.keyboard.press('Escape');
  await frame.waitForFunction(()=>!document.querySelector('.forge-score-large'));
  await s.locator('[data-view="loud"]').uncheck();

  // A video whose players repeat bars 5 to 8, which the score does not say.
  s=await open('Prøvevideo');
  await frame.waitForFunction(()=>document.querySelector('.forge-score-video video')?.duration>1&&document.querySelector('.forge-score-video video').videoWidth===320);
  const v2=truth.proevevideo,media=()=>frame.evaluate(()=>{const m=document.querySelector('.forge-score-video video');return {time:m.currentTime,paused:m.paused};});
  const to=time=>frame.evaluate(t=>new Promise(d=>{const m=document.querySelector('.forge-score-video video');m.pause();m.addEventListener('seeked',()=>d(),{once:true});m.currentTime=t;}),time);
  await s.locator('.forge-score-adjust summary').first().click();
  await s.locator('.forge-score-tap').click();assert.equal((await media()).paused,false);
  assert.equal(await s.locator('.forge-score-next').getAttribute('data-measure'),'1');
  // The button must be usable together with the video and the dashed bar.
  await page.waitForTimeout(700);await picture('tapping');
  const seen=await frame.evaluate(()=>['.forge-score-video','.forge-score-tapbar .forge-score-mark','.forge-score-next'].map(q=>{const b=document.querySelector(q).getBoundingClientRect();return b.top>=-2&&b.top+Math.min(b.height,60)<=innerHeight;}));
  assert.deepEqual(seen,[true,true,true]);
  for(const [i,m] of v2.entries()){
   await to(m.time);
   if(i===8){assert.equal(await s.locator('.forge-score-next').count(),0);await bar(s,5).click({position:{x:20,y:45}});}
   assert.equal(await s.locator('.forge-score-next').getAttribute('data-measure'),String(m.measure));
   await page.keyboard.press(['Space','m','t'][i%3]);
  }
  await picture('tapped');
  assert.ok(await s.locator('.abcjs-beam-elem').count()>=8,'loose quavers are beamed');
  let tapped=await fields('$:/huwiki/abc/recording-sync/'+encodeURIComponent('Prøvevideo'));
  assert.deepEqual(JSON.parse(tapped['repertoire-audio-order']),v2.map(m=>m.measure));assert.equal(tapped['audio-order'],'played');
  JSON.parse(tapped['repertoire-audio-sync']).forEach((m,i)=>{assert.equal(m.measure,v2[i].measure);near(m.time,v2[i].time,.06,'tapped bar');});
  await page.keyboard.press('Escape');assert.equal(await s.locator('.forge-score-next').count(),0);
  await tap(s,6);near((await media()).time,v2[5].time,.4,'video bar 6');await tap(s,6);near((await media()).time,v2[9].time,.4,'video bar 6 again');
  await s.locator('.forge-score-play').click();
  await s.getByRole('button',{name:da?'−0,05 s':'−0.05 s'}).click();
  tapped=await fields('$:/huwiki/abc/recording-sync/'+encodeURIComponent('Prøvevideo'));near(JSON.parse(tapped['repertoire-audio-sync'])[3].time,v2[3].time-.05,.06,'moved');
  // The bars can be found by listening to the video, in the order just tapped.
  await frame.waitForFunction(()=>Object.values($tw.modules.execute('$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/audio-cache.js').waveformCache).some(x=>x.audioBuffer));
  await s.locator('.forge-score-find').click();await s.locator('.forge-score-message').filter({hasText:da?'Alle 12 takter':'All 12 bars'}).waitFor();
  tapped=await fields('$:/huwiki/abc/recording-sync/'+encodeURIComponent('Prøvevideo'));JSON.parse(tapped['repertoire-audio-sync']).forEach((m,i)=>near(m.time,v2[i].time,.06,'heard bar '+i));
  await picture('video');

  // YouTube: paste a link, tap, jump, and use a separate file of the performance.
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'YouTube-video'}));
  const note=wiki.locator('[data-tiddler-title="YouTube-video"]');
  await note.locator('.forge-score-drop').waitFor();
  await note.locator('input[type=url]').fill('https://youtu.be/abcdefghijk?t=3');
  s=note.locator('.forge-score');await s.locator('.forge-score-bar').first().waitFor();await frame.waitForFunction(()=>window.fakeTube);
  assert.match(await s.locator('iframe').getAttribute('src'),/\/embed\/abcdefghijk\?enablejsapi=1/);
  assert.equal(await s.locator('[data-listen]:visible').count(),0);
  assert.deepEqual(await s.locator('.forge-score-speed option').allInnerTexts(),['50 %','75 %','100 %']);
  await s.locator('.forge-score-tap').click();
  const tube=t=>frame.evaluate(t=>{if(t!==undefined){window.fakeTube.pauseVideo();window.fakeTube.seekTo(t);}return window.fakeTube.real();},t);
  for(const [i,m] of truth['mester-jakob'].entries()){await tube(m.time+5.25);await page.waitForTimeout(60);await page.keyboard.press('Space');}
  tapped=await fields('$:/huwiki/abc/recording-sync/YouTube-video');assert.equal(JSON.parse(tapped['repertoire-audio-sync']).length,8);
  JSON.parse(tapped['repertoire-audio-sync']).forEach((m,i)=>near(m.time,truth['mester-jakob'][i].time+5.25,.3,'youtube bar'));
  await page.keyboard.press('Escape');await tap(s,4);await page.waitForTimeout(100);
  near(await tube(),truth['mester-jakob'][3].time+5.25,.6,'youtube bar 4');
  await s.locator('.forge-score-bar.forge-score-now[data-measure="5"]').waitFor();
  await s.locator('.forge-score-play').click();
  await s.locator('.forge-score-file input').setInputFiles(join(root,'plugins/audiosuite-examples/src/mester-jakob.mp3'));
  await s.locator('.forge-score-message').filter({hasText:da?'passe til videoen':'match them to the video'}).waitFor();
  await tube(truth['mester-jakob'][0].time+5.25);await page.waitForTimeout(400);
  await s.getByRole('button',{name:da?'hertil (takt 1)':'to here (bar 1)'}).click();
  tapped=await fields('$:/huwiki/abc/recording-sync/YouTube-video');JSON.parse(tapped['repertoire-audio-sync']).forEach((m,i)=>near(m.time-truth['mester-jakob'][i].time,5.25,.3,'file and video'));
  await page.waitForTimeout(900);await picture('youtube');
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Start'}));await frame.waitForFunction(()=>window.fakeTube.gone);

  {
  // One pencil: notes, pitch and bars. The overview stays open.
  s=await open('Bøjede toner');await frame.waitForFunction(()=>document.querySelector('.forge-score audio')?.duration>1);
  assert.equal(await s.locator('.forge-score-pencil,.forge-score-lane-edit').filter({visible:true}).count(),0,'the view has no editing of its own');
  const bendTitle='$:/huwiki/abc/bends/Bøjede toner',bends=async()=>(await fields(bendTitle)).text||'';
  s=await pencil('Bøjede toner');await s.locator('.forge-score-abc').waitFor();await frame.waitForFunction(()=>document.querySelector('.forge-score audio')?.duration>1);
  const area=s.locator('.forge-score-abc'),abcBefore=await area.inputValue();
  await tap(s,3);const picked=await area.evaluate(a=>a.value.slice(a.selectionStart,a.selectionEnd));assert.match(picked,/[A-Ga-g]/,'a click finds the note');
  assert.ok(await s.locator('.forge-score-picked').count()>0);
  await picture('edit-notes');
  await area.fill(abcBefore+'\n%%not finished [');await page.waitForTimeout(400);assert.equal(await s.locator('.forge-score-bar').count(),8);
  await area.fill(abcBefore.replace(/^T:.*$/m,'T:Ny titel'));await page.waitForTimeout(500);
  assert.equal(await s.locator('.forge-score-bar').count(),8);assert.equal((await fields('Bøjede toner · noder'))['abc-source'].includes('Ny titel'),false,'not saved yet');
  await s.locator('.forge-score-save').click();assert.ok((await fields('Bøjede toner · noder'))['abc-source'].includes('Ny titel'));
  assert.equal(await area.count(),1);assert.equal(await s.locator('.forge-score-save').isDisabled(),true);
  // A bend straight on the note that was clicked, without leaving the notes.
  await tap(s,3);assert.equal(await s.locator('.forge-score-strip strong').innerText(),(da?'Takt 3, ':'Bar 3, ')+'A4:');
  await s.locator('.forge-score-strip select').selectOption('up1');assert.match(await bends(),/^bar 3 note 1: 0% 0, 30% 100, 100% 100$/);
  await s.locator('.forge-score-strip').getByRole('button',{name:'Vibrato'}).click();assert.match(await bends(),/vibrato 30 5.5 25%/);
  await page.waitForTimeout(500);await picture('note-bend');
  await s.locator('.forge-score-draw').click();assert.match(await s.locator('.forge-score-exact').inputValue(),/^0% 0, 30% 100/);
  await s.getByRole('button',{name:da?'Nulstil tonen':'Reset note'}).click();assert.equal(await bends(),'');
  await s.locator('.forge-score-done').click();await s.locator('.forge-score-lane-edit').first().click();
  // Draw a bend, move a point, add vibrato, reset and undo.
  await s.locator('[data-edit="pitch"]').click();
  const penLane=async key=>frame.evaluate(k=>{const w=(function find(x){if(x.systems&&x.bends)return x;for(const c of x.children||[]){const y=find(c);if(y)return y;}})($tw.rootWidget);for(const y of w.systems)for(const n of y.notes)if(n.key===k){const b=y.pen.getBoundingClientRect();y.pen.scrollIntoView({block:'center'});return {i:w.systems.indexOf(y),x0:n.x0,x1:n.x1,y:n.y-y.lane.top,up:y.toY(n.pitch+1)-n.y,shown:b.height};}},key);
  let n=await penLane('1.1');assert.ok(n.shown>200);
  const pen=()=>s.locator('.forge-score-pen').nth(n.i),box=async()=>pen().boundingBox();
  const click=async(x,y,o)=>pen().click({position:{x,y},...o});
  await click(n.x0+4,n.y);n=await penLane('1.1');let q=await box();
  await page.mouse.move(q.x+n.x0+1,q.y+n.y);await page.mouse.down();for(let i=1;i<=20;i++)await page.mouse.move(q.x+n.x0+(n.x1-n.x0)*i/20,q.y+n.y+n.up*Math.min(1,i/10));await page.mouse.up();
  let line=(await bends()).trim();assert.match(line,/^bar 1 note 1: 0% 0, .*100% 100$/);assert.ok(line.split(',').length<=5,line);
  assert.equal(await s.locator('.forge-score-sign').first().innerText(),'↗');
  await picture('edit-pitch');
  await s.locator('[data-pen="points"]').click();n=await penLane('1.1');q=await box();
  await page.mouse.move(q.x+n.x1-1,q.y+n.y+n.up);await page.mouse.down();await page.mouse.move(q.x+n.x1-1,q.y+n.y-n.up,{steps:5});await page.mouse.up();
  assert.match(await bends(),/100% -100/,'a point is dragged');
  const before=(await bends()).split(',').length;n=await penLane('1.1');await click(n.x0+(n.x1-n.x0)*.25,n.y-n.up);assert.equal((await bends()).split(',').length,before+1,'a point is added');
  await s.getByRole('button',{name:da?'Slet punkt':'Delete point'}).click();assert.equal((await bends()).split(',').length,before);
  await s.locator('.forge-score-slider input').first().evaluate(i=>{i.value=40;i.dispatchEvent(new Event('change'));});assert.match(await bends(),/vibrato 40 5 25%/);
  await s.locator('.forge-score-exact').fill('0% 0, 50% 200');await s.locator('.forge-score-exact').blur();assert.match(await bends(),/^bar 1 note 1: 0% 0, 50% 200$/);
  await s.getByRole('button',{name:da?'Nulstil tonen':'Reset note'}).click();assert.equal(await bends(),'');
  await s.getByRole('button',{name:da?'Fortryd':'Undo',exact:true}).click();assert.match(await bends(),/50% 200/);
  const tone=await frame.evaluate(()=>{const w=(function find(x){if(x.systems&&x.bends)return x;for(const c of x.children||[]){const y=find(c);if(y)return y;}})($tw.rootWidget);let seen;const old=w.bendTone;w.bendTone=function(o,c,at,sec){const real=o.detune.setValueCurveAtTime.bind(o.detune);o.detune.setValueCurveAtTime=(v,a,d)=>{seen=[v[0],v[v.length-1]];return real(v,a,d);};return old.call(this,o,c,at,sec);};w.audition();w.bendTone=old;return seen;});
  assert.deepEqual(tone,[0,200],'the bend is heard');
  const all=s.getByRole('button',{name:da?'Hent alle':'Copy all'});await frame.waitForFunction(()=>[...document.querySelectorAll('.forge-score-edit button')].some(b=>/Hent alle|Copy all/.test(b.textContent)&&!b.disabled),null,{timeout:20000});
  await all.click();assert.ok((await bends()).split('\n').length>=3,'heard bends are copied: '+await bends());assert.match(await bends(),/bar 2 note 1: .*vibrato/);
  await picture('edit-heard');
  await s.locator('[data-edit="bars"]').click();assert.equal(await s.locator('.forge-score-edit .forge-score-find').isVisible(),true);await picture('edit-bars');
  await s.locator('.forge-score-done').click();assert.equal(await s.locator('.forge-score-edit').isVisible(),false);assert.equal(await s.locator('.forge-score-adjust:not(.forge-score-fine)').count(),1);
  // The note's own pencil opens the same view, and saving the draft keeps a new selection.
  await putDown();await page.waitForTimeout(300);
  await frame.evaluate(()=>{$tw.wiki.addTiddler({title:"Draft of 'Bøjede toner'",...$tw.wiki.getTiddler('Bøjede toner').fields,title:"Draft of 'Bøjede toner'",'draft.of':'Bøjede toner','draft.title':'Bøjede toner'});$tw.wiki.addTiddler({title:'$:/StoryList',list:"[[Draft of 'Bøjede toner']]"});});
  s=wiki.locator('.tc-tiddler-edit-frame .forge-score');await s.locator('.forge-score-abc').waitFor();assert.equal(await s.locator('.forge-score-sign').count()>=3,true);
  await page.waitForTimeout(900);await picture('pencil');
  await frame.evaluate(()=>{const w=(function find(x){if(x.systems&&x.bends)return x;for(const c of x.children||[]){const y=find(c);if(y)return y;}})($tw.rootWidget);w.setRegion(1,2);});
  assert.equal((await fields("Draft of 'Bøjede toner'"))['start-seconds'],'1');
  // Closing the note asks about unsaved notation.
  let asked=0;page.once('dialog',d=>{asked++;return d.accept();});
  await s.locator('.forge-score-abc').fill((await fields('Bøjede toner · noder'))['abc-source'].replace('Ny titel','Husket titel'));
  await frame.evaluate(()=>{$tw.wiki.deleteTiddler("Draft of 'Bøjede toner'");$tw.wiki.addTiddler({title:'$:/StoryList',list:'Start'});});
  await page.waitForTimeout(900);assert.equal(asked,1);assert.ok((await fields('Bøjede toner · noder'))['abc-source'].includes('Husket titel'));
  }

  // Placing bars to a video that plays: the buttons stay under the pointer.
  s=await pencil('Prøvevideo');await frame.waitForFunction(()=>document.querySelector('.forge-score video')?.duration>1);
  {
   await s.locator('[data-edit="bars"]').click();
   await s.getByRole('button',{name:da?'Fjern alle':'Remove all'}).click();
   await frame.evaluate(()=>{const v=document.querySelector('.forge-score video');v.muted=true;v.currentTime=0;});await s.locator('.forge-score-play').click();await page.waitForTimeout(1500);
   const place=async()=>s.locator('.forge-score-mark').boundingBox(),one=await place();let moved=0;
   for(let i=0;i<25;i++){await page.waitForTimeout(200);const b=await place();moved=Math.max(moved,Math.abs(b.y-one.y));}
   assert.ok(moved<3,'the button moved '+moved+' px while the video played');
   await s.locator('.forge-score-mark').click();assert.match(await s.locator('.forge-score-message').innerText(),da?/Takt 1 begynder ved/:/Bar 1 begins at/);
   await picture('placing');await s.locator('.forge-score-play').click();
   await s.getByRole('button',{name:da?'Fjern alle':'Remove all'}).click();await s.locator('.forge-score-press select').selectOption('beat');await frame.evaluate(()=>{document.querySelector('.forge-score video').currentTime=0;});
   await s.locator('.forge-score-tap').click();for(let i=0;i<9;i++){await page.waitForTimeout(400);await page.keyboard.press(' ');}assert.match(await s.locator('.forge-score-mark').innerText(),da?/slag \d nu/:/beat \d now/);await picture('beats');await page.keyboard.press('t');await page.waitForTimeout(80);assert.match(await s.locator('.forge-score-mark').innerText(),da?/slag 2 nu/:/beat 2 now/);await page.keyboard.press('Escape');await page.waitForTimeout(300);
   {const m=JSON.parse((await frame.evaluate(()=>{const w=(function find(x){if(x.systems&&x.bends)return x;for(const c of x.children||[]){const y=find(c);if(y)return y;}})($tw.rootWidget);return $tw.wiki.getTiddler(w.syncTitle).fields['repertoire-audio-sync'];})));assert.ok(m.length>=9,String(m.length));assert.ok(m.filter(x=>x.part).length>=5);assert.deepEqual(m.map(x=>x.time),m.map(x=>x.time).sort((a,b)=>a-b));}
   await putDown();
  }
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Start'}));
  // Your own file: choose it, find the bars, keep it in the wiki.
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[Din egen optagelse]]'}));
  s=wiki.locator('[data-tiddler-title="Din egen optagelse"] .forge-score');await s.locator('.forge-score-drop').waitFor();await picture('choose-file');
  await s.locator('.forge-score-pick input').setInputFiles({name:'noter.txt',mimeType:'text/plain',buffer:Buffer.from('x')});assert.match(await s.locator('.forge-score-problem').innerText(),/MP3/);
  await s.locator('.forge-score-pick input').setInputFiles({name:'Min sang.mp3',mimeType:'audio/mpeg',buffer:Buffer.from((await frame.evaluate(()=>$tw.wiki.getTiddlerText('Riff i A · optagelse'))),'base64')});
  await frame.waitForFunction(()=>document.querySelector('.forge-score audio')?.duration>10);assert.equal(await s.locator('.forge-score-bar').count(),8);
  s=await pencil('Din egen optagelse');await s.locator('[data-edit="bars"]').click();await page.waitForTimeout(900);await s.locator('.forge-score-find').click();
  await s.locator('.forge-score-message').filter({hasText:da?'Alle 8 takter':'All 8 bars'}).waitFor();
  const own='$:/huwiki/abc/recording-sync/Din%20egen%20optagelse';JSON.parse((await fields(own))['repertoire-audio-sync']).forEach((m,i)=>near(m.time,truth['riff-i-a'][i].time,.12,'own file'));
  assert.equal((await fields(own))['audio-file'],'Min sang.mp3');
  await s.getByRole('button',{name:da?/Gem filen i wikien/:/Keep the file/}).click();await s.locator('.forge-score-from .forge-score-note').filter({hasText:da?'ligger nu i wikien':'now in the wiki'}).waitFor();
  assert.equal((await fields('Min sang.mp3')).type,'audio/mpeg');await picture('own-file');

  // A recording in another key: score and names always agree, in either key.
  await frame.evaluate(()=>{const n=$tw.wiki.getTiddler('Bøjede toner · noder');$tw.wiki.addTiddler(new $tw.Tiddler(n,{title:'Prøve i C',"abc-source":n.fields['abc-source'].replace('K:G','K:C').replace(/^(G2 .*|d2 .*)$/gm,x=>x.replace(/[A-Ga-g]/g,c=>({G:'c',B:'e',d:'g',A:'d',E:'A',e:'a'})[c]))}));
   $tw.wiki.addTiddler({title:'Anden toneart',text:'<$forge-audio-score tune="Prøve i C" src="Bøjede toner · optagelse"/>'});});
  s=await open('Anden toneart');await frame.waitForFunction(()=>document.querySelector('.forge-score audio')?.duration>20);
  s=await pencil('Anden toneart');await s.locator('[data-edit="bars"]').click();await page.waitForTimeout(900);await s.locator('.forge-score-find').click();
  await s.locator('.forge-score-key').filter({hasText:da?'5 halvtoner lavere end noderne (G-dur, ikke C-dur)':'5 semitones lower than written (G major, not C major)'}).waitFor();
  await s.locator('[data-edit="abc"]').click();
  const firstNote=async()=>{await tap(s,1);return s.locator('.forge-score-strip strong').innerText();};
  assert.match(await firstNote(),/C5/);
  await s.getByRole('button',{name:da?'Vis noderne i G-dur':'Show the score in G major'}).click();await page.waitForTimeout(400);
  assert.match(await firstNote(),/G4/);assert.match(await s.locator('.forge-score-key').innerText(),da?/vises i G-dur.*skrevet i C-dur/s:/in G major.*written in C major/s);
  assert.equal(await s.locator('.forge-score-bar').count(),8);await page.waitForTimeout(300);await picture('other-key');
  await s.getByRole('button',{name:da?'Vis dem, som de er skrevet':'Show it as written'}).click();await page.waitForTimeout(400);assert.match(await firstNote(),/C5/);

  // Repeats and endings: every note can be clicked, in the view and with each tool open.
  await frame.evaluate(()=>{const n=$tw.wiki.getTiddler('Bøjede toner · noder');$tw.wiki.addTiddler(new $tw.Tiddler(n,{title:'Med gentagelser',"abc-source":'X:1\nT:Med gentagelser\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\nV:1\nCDEF|:GABc|[1-3cBAG:|[4[M:2/4]EF|:[M:4/4]c4:|C4|]\nV:2\nC,4|:G,4|[1-3A,4:|[4[M:2/4]E,2|:[M:4/4]C4:|C,4|]'}));
   $tw.wiki.addTiddler({title:'Gentagelser',text:'<$forge-audio-score tune="Med gentagelser" src="Bøjede toner · optagelse"/>'});});
  await putDown();s=await open('Gentagelser');await s.locator('.abcjs-note').first().waitFor();const quiet=errors.length;
  for(const tool of [null,'abc','roll','pitch','bars']){
   if(tool==='abc'){s=await pencil('Gentagelser');await s.locator('.abcjs-note').first().waitFor();}if(tool)await s.locator('[data-edit="'+tool+'"]').click();
   const n=await s.evaluate(el=>{const notes=[...el.querySelectorAll('.abcjs-note')];for(const e of notes){const r=e.getBoundingClientRect(),o={bubbles:true,cancelable:true,composed:true,clientX:r.x+r.width/2,clientY:r.y+r.height-4,pointerId:1,button:0,isPrimary:true};for(const k of ['pointerdown','pointerup','click'])e.dispatchEvent(new (k==='click'?MouseEvent:PointerEvent)(k,o));}return notes.length;});
   assert.ok(n>=20,'notes to click: '+n);await page.waitForTimeout(100);assert.deepEqual(errors.slice(quiet),[],'clicking notes with '+(tool||'no tool')+' open');
  }
  await putDown();
  // The tune's own pencil: the score editor, and the piano roll for the same draft.
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'Rulle',tags:'ABC','abc-source':'X:1\nT:Rulle\nM:4/4\nL:1/8\nQ:1/4=100\nK:C\nC2 E2 G2 z2|c4 G4|]'}));
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Rulle'}));await page.waitForTimeout(500);assert.equal(await wiki.locator('[data-tiddler-title="Rulle"] .forge-score').count(),0);
  s=await pencil('Rulle');{
   const abc=async()=>(await fields("Draft of 'Rulle'"))['abc-source'].split('\n').pop(),lane=s.locator('.forge-roll').first(),note=n=>s.locator('.forge-roll-note:not(.forge-roll-rest)').nth(n),step=async()=>{await page.waitForTimeout(120);return abc();};
   assert.equal(await wiki.locator('.huwabc-edit-workshop').isVisible(),true);await s.locator('[data-edit="roll"]').click();await note(4).waitFor();assert.equal(await wiki.locator('.huwabc-edit-workshop').isVisible(),false);
   const drag=async(from,dx,dy)=>{const b=await from.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+dx/2,b.y+b.height/2+dy/2,{steps:3});await page.mouse.move(b.x+b.width/2+dx,b.y+b.height/2+dy,{steps:3});await page.mouse.up();return step();};
   await frame.evaluate(()=>document.querySelector('.forge-roll').scrollIntoView({block:'center'}));await page.waitForTimeout(200);await picture('roll-start');const semitone=await frame.evaluate(()=>{const n=[...document.querySelectorAll('.forge-roll-note:not(.forge-roll-rest)')].map(x=>x.getBoundingClientRect().top);return (n[0]-n[1])/4;});
   assert.equal(await drag(note(0),0,-2*semitone),'D2 E2 G2 z2|c4 G4|]','the mouse moves a note');
   await page.keyboard.press('Shift+ArrowUp');assert.equal(await step(),'^D2 E2 G2 z2|c4 G4|]');await page.keyboard.press('Control+z');assert.equal(await step(),'D2 E2 G2 z2|c4 G4|]');
   await page.keyboard.press('-');assert.equal(await step(),'D3/2 z/ E2 G2 z2|c4 G4|]','keys change the length');await page.keyboard.press('+');assert.equal(await step(),'D2 E2 G2 z2|c4 G4|]');
   await page.keyboard.press('ArrowRight');await page.keyboard.press('Delete');assert.equal(await step(),'D2 z2 G2 z2|c4 G4|]');await page.keyboard.press('4');await page.keyboard.press('f');assert.equal(await step(),'D2 F z G2 z2|c4 G4|]');
   {const b=await note(2).boundingBox();await page.mouse.click(b.x+b.width/3,b.y+b.height/2);await page.waitForTimeout(60);const e=await s.locator('.forge-roll-chosen .forge-roll-edge').boundingBox();await page.mouse.move(e.x+e.width/2,e.y+e.height/2);await page.mouse.down();const r=await s.locator('.forge-roll-rest').nth(1).boundingBox();await page.mouse.move(r.x+r.width-2,e.y+e.height/2,{steps:5});await page.mouse.up();assert.equal(await step(),'D2 F z G4|c4 G4|]','the end is dragged');}
   await picture('roll');
   {const b=await lane.boundingBox();await page.mouse.move(b.x+b.width-3,b.y+3);await page.mouse.down();await page.mouse.move(b.x+3,b.y+b.height-3,{steps:5});await page.mouse.up();}
   const many=await s.locator('.forge-roll-chosen').count();assert.ok(many>=3);await page.keyboard.press('ArrowDown');const down=await step();assert.match(down,/^C2 E z F4\|/,down);await page.keyboard.press('Escape');assert.equal(await s.count(),1,'Escape does not throw the draft away');
   // The two editors share one draft and one Undo, and saving keeps it all.
   await s.locator('[data-edit="score"]').click();const area=wiki.locator('.huwabc-code');await area.waitFor();assert.ok((await area.inputValue()).endsWith(down));await wiki.locator('.huwabc-edit-preview svg .abcjs-note').first().waitFor();
   await s.locator('[data-edit="pitch"]').click();await s.locator('.forge-score-shape').selectOption('up1');await page.waitForTimeout(100);
   await frame.evaluate(()=>document.querySelector('.tc-tiddler-edit-frame .tc-btn-\\%24\\%3A\\%2Fcore\\%2Fui\\%2FButtons\\%2Fsave').click());await page.waitForTimeout(700);
   const f=await fields('Rulle');assert.ok(f['abc-source'].endsWith(down));assert.match(f['transcribed-state'],/bar 1 note 1/);assert.equal(await frame.evaluate(()=>$tw.wiki.filterTiddlers('[prefix[$:/huwiki/abc/]search:title[Draft]]').length),0);
  }

  // Write the notes from the sound, correct them, and mark the beats.
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Transskribér'}));
  s=wiki.locator('[data-tiddler-title="Transskribér"] .forge-score');await s.locator('.forge-score-write').click();await s.locator('.forge-score-bar').first().waitFor({timeout:30000});
  {
   const note='$:/huwiki/abc/recording-sync/Transskrib%C3%A9r',written=async()=>(await fields((await fields(note))['transcribed-tune']))['abc-source'],said=()=>s.locator('.forge-score-edit .forge-score-message').first().innerText();
   const abc=await written();assert.ok(abc.replace(/\s+/g,' ').includes("A,2 CD E2 GE | D2 CD- D4 | A,2 CD E2 AG | E2 DC- C4 | A2 GE D2 EG | A2 cA G4 | E2 DC D2 CA, | G,2 A,2- A,4 |]"),abc);
   assert.equal(await s.locator('.forge-score-bar').count(),8);JSON.parse((await fields(note))['repertoire-audio-sync']).forEach((m,i)=>near(m.time,truth['riff-i-a'][i].time,.12,'written bars'));
   assert.match(await said(),da?/Hørt: 36 toner, 4\/4/:/Heard: 36 notes, 4\/4/);await page.waitForTimeout(400);await picture('transcribe');
   const pick=async(n,v)=>{const before=await written();await s.locator('.forge-score-edit select').nth(n).selectOption(v);await frame.waitForFunction(([t,b])=>$tw.wiki.getTiddler($tw.wiki.getTiddler(t).fields['transcribed-tune']).fields['abc-source']!==b,[note,before]);await page.waitForTimeout(150);return written();};
   assert.match(await pick(0,'3/4'),/^M:3\/4$/m);assert.match(await pick(0,'4/4'),/^M:4\/4$/m);assert.match(await pick(1,"Em"),/^K:Em$/m);assert.match(await pick(1,"Am"),/^K:Am$/m);
   await s.locator('.forge-score-more summary').click();await s.locator('.forge-score-more .forge-score-number').fill('5');await s.locator('.forge-score-more select').nth(2).selectOption('2/4');await s.locator('.forge-score-more select').nth(3).selectOption('Dm');
   await s.getByRole('button',{name:da?'Tilføj':'Add',exact:true}).click();await s.locator('.forge-score-changes button').waitFor();assert.match(await written(),/\[M:2\/4\]\[K:Dm\]/);assert.match((await fields(note)).transcribe,/meter: 4\/4\nkey: Am\nbar 5: 2\/4 Dm/);
   await page.waitForTimeout(300);await picture('transcribe-change');await s.locator('.forge-score-changes button').click();await frame.waitForFunction(()=>!document.querySelector('.forge-score-changes button'));assert.doesNotMatch(await written(),/\[M:/);
   // Click the note where a bar begins; then let the tune begin with a rest; then cut.
   const pickHead=async n=>{const b=await frame.evaluate(n=>{const h=document.querySelectorAll('.forge-score .abcjs-note')[n];h.scrollIntoView({block:'center'});const r=(h.querySelector('.abcjs-notehead')||h).getBoundingClientRect(),o=document.querySelector('.forge-score-bar').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};},n),o=await page.locator('#wiki').boundingBox();await page.mouse.click(o.x+b.x,o.y+b.y);await page.waitForTimeout(150);};
   const press=async name=>{const before=await written();await s.getByRole('button',{name}).click();await frame.waitForFunction(([t,b])=>$tw.wiki.getTiddler($tw.wiki.getTiddler(t).fields['transcribed-tune']).fields['abc-source']!==b,[note,before]);await page.waitForTimeout(250);return written();};
   await pickHead(3);assert.match(await s.locator('.forge-score-strip strong').innerText(),da?/E4 i takt 1 er/:/E4 in bar 1 is/);await picture('place-note');
   let moved2=await press(da?/Takten begynder her/:/The bar begins here/);assert.match(moved2,/\n(z\d? )*A,2 CD \| E2 GE D2 CD/,moved2);
   await s.locator('.forge-score-strip select').selectOption('5');moved2=await press(da?/Sæt tonen dér/:/Put the note there/);assert.match(moved2,/\nA,2 CD E2 GE \| D2/,moved2);
   await pickHead(0);await s.locator('.forge-score-strip select').selectOption('3');moved2=await press(da?/Sæt tonen dér/:/Put the note there/);assert.match(moved2,/\nz2 A,2 CD E2 \| GE D2/,moved2);await picture('place-rest');
   await pickHead(6);await s.locator('.forge-score-strip select').selectOption('1');moved2=await press(da?/Skær det før væk/:/Cut what is before/);assert.match(moved2,/\nD2 CD- D4 \| A,2 CD/,moved2);assert.match((await fields(note)).transcribe,/from: 2\.\d+/);
   await press(da?'Fjern markeringer':'Remove marks');
   // Tap four bars with a small error each; the rest follows what is heard.
   await s.locator('.forge-score-edit .forge-score-press select').selectOption('bar');
   await s.getByRole('button',{name:da?'⏺ Tryk første slag':'⏺ Tap the first beat'}).click();
   for(let i=0;i<4;i++){await frame.waitForFunction(t=>document.querySelector('.forge-score audio').currentTime>=t,truth['riff-i-a'][i].time,{polling:10,timeout:9000});await page.keyboard.press(' ');}
   await page.waitForTimeout(200);await picture('transcribe-tap');await page.keyboard.press('Escape');await frame.waitForFunction(t=>/bars: /.test($tw.wiki.getTiddler(t).fields.transcribe||''),note);await page.waitForTimeout(300);
   assert.ok((await written()).replace(/\s+/g,' ').includes("A,2 CD E2 GE | D2 CD- D4 | A,2 CD E2 AG | E2 DC- C4 | A2 GE D2 EG | A2 cA G4 | E2 DC D2 CA, | G,2 A,2- A,4 |]"),await written());
   // The same by every beat, as for a video. T begins a new bar when the count is lost.
   await s.locator('.forge-score-edit .forge-score-press select').selectOption('beat');await s.getByRole('button',{name:da?'⏺ Tryk alle slag':'⏺ Tap every beat'}).click();
   {const bars=truth['riff-i-a'];for(let i=0;i<3;i++)for(let q=0;q<(i===1?3:4);q++){const at=bars[i].time+(bars[i+1].time-bars[i].time)*q/4;await frame.waitForFunction(t=>document.querySelector('.forge-score audio').currentTime>=t,at,{polling:10,timeout:9000});await page.keyboard.press(i&&!q?'t':' ');}}
   assert.match(await s.locator('.forge-score-mark').innerText(),da?/Takt 4/:/Bar 4/);await page.keyboard.press('Escape');await frame.waitForFunction(t=>/beats: [^|]+\|[^|]+\|/.test($tw.wiki.getTiddler(t).fields.transcribe||''),note);
   assert.equal((await fields(note)).transcribe.match(/beats: (.*)/)[1].split('|').map(x=>x.trim().split(' ').length).join(),'4,3,4');await press(da?'Fjern markeringer':'Remove marks');
   // A note is corrected by hand. Writing again asks first.
   await s.locator('[data-edit="abc"]').click();await s.locator('.forge-score-abc').fill((await written()).replace('A,2 CD','A,2 C^D'));await s.locator('.forge-score-save').click();assert.ok((await written()).includes('^D'));
   await s.locator('[data-edit="write"]').click();let asked=0;page.once('dialog',d=>{asked++;return d.dismiss();});await s.locator('.forge-score-edit select').nth(0).selectOption('3/4');await page.waitForTimeout(500);assert.equal(asked,1);assert.ok((await written()).includes('^D'),'own corrections are kept');
   // Another recording, without reloading, although one is chosen in the list.
   const first=(await fields(note))['transcribed-tune'],bytes=async t=>Buffer.from(await frame.evaluate(t=>$tw.wiki.getTiddlerText(t),t),'base64');
   await s.locator('.forge-score-new .forge-score-pick input').setInputFiles({name:'Anden.mp3',mimeType:'audio/mpeg',buffer:await bytes('Mester Jakob · optagelse')});await s.locator('.forge-score-write').click();
   await frame.waitForFunction(([t,f])=>$tw.wiki.getTiddler(t).fields['transcribed-tune']!==f&&document.querySelectorAll('.forge-score-bar').length===8,[note,first],{timeout:30000});
   assert.match(await written(),/^K:G$/m);assert.match(await s.locator('.forge-score-from').innerText(),/Anden\.mp3/);await page.waitForTimeout(300);await picture('transcribe-new');
   // The first one is still there, with the correction made by hand.
   const list=wiki.locator('[data-tiddler-title="Transskribér"] select').first();
   await list.selectOption('');await page.waitForTimeout(400);await list.selectOption('Riff i A · optagelse');await s.getByRole('button',{name:da?'Åbn noderne fra sidst':'Open the notes from last time'}).click();await s.locator('.forge-score-bar').first().waitFor();
   assert.equal((await fields(note))['transcribed-tune'],first);assert.ok((await written()).includes('^D'));
   await s.locator('.forge-score-pencil').click();assert.ok(await s.locator('.forge-score-edit option[value="7/8"]').count()>=1);
   await s.locator('.forge-score-done').click();
  }

  // Record with the silent metronome, cut, and get the notes.
  await frame.evaluate(()=>{$tw.wiki.addTiddler({title:'Optag',text:'<$forge-audio-score/>'});$tw.wiki.addTiddler({title:'$:/StoryList',list:'Optag'});});
  s=wiki.locator('[data-tiddler-title="Optag"] .forge-score');await s.locator('.forge-score-mic').click();
  {
   const box=s.locator('.forge-score-recorder'),pickers=box.locator('select');await pickers.nth(0).selectOption('(3+2+2)/8');assert.equal(await box.locator('.forge-score-lamp').count(),7);assert.match(await box.innerText(),da?/ottendedele i minuttet/:/quavers a minute/);
   await pickers.nth(0).selectOption('4/4');await box.locator('input').fill('120');await box.locator('input').blur();assert.equal(await box.locator('.forge-score-lamp').count(),4);
   await s.locator('.forge-score-record').click();await box.filter({hasText:da?'Klar':'Ready'}).waitFor();await picture('record-count');
   await box.filter({hasText:da?/Optager 0:0[1-9]/:/Recording 0:0[1-9]/}).waitFor();assert.equal(await frame.evaluate(()=>parseFloat(document.querySelector('.forge-score-level span').style.width)>10),true,'the level moves');await picture('record');
   await page.waitForTimeout(4500);await s.locator('.forge-score-record').click();
   await s.locator('.forge-score-trimmer').waitFor();const numbers=s.locator('.forge-score-trim input');const length=async()=>Number(await numbers.nth(1).inputValue())-Number(await numbers.nth(0).inputValue());assert.ok(await length()>4);
   const before=await length(),c=await s.locator('.forge-score-trimmer').boundingBox();await page.waitForTimeout(200);await page.mouse.move(c.x+c.width-4,c.y+50);await page.mouse.down();await page.mouse.move(c.x+c.width*.85,c.y+50,{steps:4});await page.mouse.up();assert.ok(await length()<before-.4,'the edge is dragged');
   await s.locator('.forge-score-hear').click();await page.waitForTimeout(300);assert.match(await s.locator('.forge-score-hear').innerText(),/Stop/);await s.locator('.forge-score-hear').click();await picture('record-cut');
   const kept=await length();await s.locator('.forge-score-write').click();await s.locator('.forge-score-bar').first().waitFor({timeout:30000});await page.waitForTimeout(500);
   const f=await fields('$:/huwiki/abc/recording-sync/Optag'),abc=(await fields(f['transcribed-tune']))['abc-source'];assert.match(abc,/^M:4\/4$/m);assert.match(abc,/^Q:1\/4=1(19|20|21)$/m);assert.doesNotMatch(abc,/L:1\/16/);{const n=(await frame.evaluate(src=>{const A=$tw.modules.execute('$:/plugins/huwiki/audiosuite-abc/align.js'),ABC=$tw.modules.execute('$:/plugins/huwiki/abc/vendor/abcjs.js');return A.notes(ABC.parseOnly(src)[0]).map(x=>x.duration);},abc)).slice(1,-1);assert.ok(n.length>=6&&n.every(x=>x===.25),abc);}assert.match(f.transcribe,/meter: 4\/4\nbars: /);
   near(await frame.evaluate(()=>document.querySelector('.forge-score audio').duration),kept,.1,'the cut recording');assert.match(await s.locator('.forge-score-from').innerText(),/\.wav/);await picture('record-notes');
   // Film while playing. The film stays whole and has the notes at the right times.
   page.on('dialog',d=>d.accept());
   await s.locator('.forge-score-new .forge-score-mic').click();await box.locator('select').last().selectOption('user');await frame.waitForFunction(()=>document.querySelector('.forge-score-camera')?.videoWidth>0);
   await s.locator('.forge-score-record').click();await box.filter({hasText:da?/Optager 0:0[1-9]/:/Recording 0:0[1-9]/}).waitFor();assert.equal(await box.locator('select').last().isDisabled(),true);await picture('film');await page.waitForTimeout(6000);await s.locator('.forge-score-record').click();
   await s.locator('.forge-score-trimmer').waitFor({timeout:20000});await picture('film-cut');assert.equal(await frame.evaluate(()=>!document.querySelector('.forge-score-camera')),true);
   const [got]=await Promise.all([page.waitForEvent('download'),s.getByRole('button',{name:da?/Hent optagelsen/:/Download the recording/}).click()]);assert.match(got.suggestedFilename(),/^Film .*\.(mp4|webm)$/);
   await numbers.first().fill('1.5');await numbers.first().blur();
   await s.locator('.forge-score-write').click();await s.locator('.forge-score-bar').first().waitFor({timeout:30000});await page.waitForTimeout(1200);
   {const f=await fields('$:/huwiki/abc/recording-sync/Optag'),v=await frame.evaluate(()=>{const v=document.querySelector('.forge-score video');return {duration:v.duration,at:v.currentTime,width:v.videoWidth};});
    console.log('film',got.suggestedFilename(),JSON.stringify(v),f.transcribe.replace(/\n/g,' | '),(await fields(f['transcribed-tune']))['abc-source'].split('\n').slice(-2).join(' '));
    assert.ok(Number.isFinite(v.duration)&&v.duration>6&&v.at<.2&&v.width>0);assert.match(f['audio-file'],/^Film /);assert.match(f.transcribe,/meter: 4\/4/);
    const bars=JSON.parse(f['repertoire-audio-sync']).map(b=>b.time);assert.ok(bars.length>=3,String(bars));near(bars[2]-bars[1],2,.12,'two seconds a bar');assert.ok(bars[0]>=1,'the first bar is short after a cut');await picture('film-notes');}
   // A file can be cut too. A video stays whole, and only the part is written.
   await s.locator('.forge-score-new .forge-score-pick input').setInputFiles({name:'Klip.mp4',mimeType:'video/mp4',buffer:Buffer.from(await frame.evaluate(()=>$tw.wiki.getTiddlerText('Prøvevideo · optagelse')),'base64')});
   // The cutting tool is drawn again for the new file.
   await frame.waitForFunction(()=>Number(document.querySelectorAll('.forge-score-trim input')[1]?.value)>20);await page.waitForTimeout(300);
   await numbers.first().fill('2');await numbers.first().blur();await numbers.nth(1).fill('12');await numbers.nth(1).blur();await s.locator('.forge-score-write').click();await s.locator('.forge-score-bar').first().waitFor({timeout:30000});await page.waitForTimeout(500);
   assert.match((await fields('$:/huwiki/abc/recording-sync/Optag')).transcribe,/from: 2\nto: 12/);assert.ok(await frame.evaluate(()=>document.querySelector('.forge-score video').duration>25));assert.ok(await s.locator('.forge-score-bar').count()<=6);
  }

  // Notes for a YouTube video, written from the same video as a file.
  await frame.evaluate(()=>{$tw.wiki.addTiddler({title:'Fra YouTube',text:'<$forge-audio-score src="https://youtu.be/abcdefghijk"/>'});$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[Fra YouTube]]'});});
  s=wiki.locator('[data-tiddler-title="Fra YouTube"] .forge-score');await s.locator('.forge-score-drop').filter({hasText:'YouTube Studio'}).waitFor();await picture('youtube-file');
  await s.locator('.forge-score-pick input').setInputFiles({name:'Vores video.mp3',mimeType:'audio/mpeg',buffer:Buffer.from(await frame.evaluate(()=>$tw.wiki.getTiddlerText('Mester Jakob · optagelse')),'base64')});
  await s.locator('.forge-score-write').click();await s.locator('.forge-score-bar').first().waitFor({timeout:30000});await page.waitForTimeout(700);
  {
   const f=await fields('$:/huwiki/abc/recording-sync/Fra%20YouTube');assert.equal(f['transcribed-from'],'YouTube abcdefghijk');JSON.parse(f['repertoire-audio-sync']).forEach((m,i)=>near(m.time-Number(f['file-offset']),truth['mester-jakob'][i].time,.13,'YouTube bars'));
   assert.equal(f['transcribed-tune'],'Vores video'+(da?' · transskription':' · transcription'));assert.equal(await s.locator('iframe').count(),1);assert.equal(await s.locator('audio').count(),0);
   assert.equal(await frame.evaluate(()=>$tw.wiki.filterTiddlers('[all[tiddlers]prefix[Vores video]type[audio/mpeg]]').length),0,'the file is not stored');
   // The file is shorter than the video: its beginning was cut away.
   near(Number(f['file-offset']),60-await frame.evaluate(()=>{const b=atob($tw.wiki.getTiddlerText('Mester Jakob · optagelse'));return new OfflineAudioContext(1,1,44100).decodeAudioData(Uint8Array.from(b,c=>c.charCodeAt(0)).buffer).then(x=>x.duration);}),.1,'cut');
   await s.locator('.forge-score-number').first().waitFor();assert.match(await s.locator('.forge-score-edit').innerText(),da?/kortere end videoen/:/shorter than the video/);
   // Press when the first note sounds in the video.
   await s.locator('.forge-score-play').click();await page.waitForTimeout(2000);await s.locator('.forge-score-first').click();const seen=await frame.evaluate(()=>window.fakeTube.getCurrentTime());await s.locator('.forge-score-play').click();
   near(JSON.parse((await fields('$:/huwiki/abc/recording-sync/Fra%20YouTube'))['repertoire-audio-sync'])[0].time,seen,.6,'first note in the video');
   const kept=(await fields('$:/huwiki/abc/recording-sync/Fra%20YouTube'))['file-offset'];
   await s.locator('.forge-score-edit select').first().selectOption('2/4');await frame.waitForFunction(()=>document.querySelectorAll('.forge-score-bar').length===16);
   near(JSON.parse((await fields('$:/huwiki/abc/recording-sync/Fra%20YouTube'))['repertoire-audio-sync'])[0].time,seen,.6,'still after a new choice');assert.equal((await fields('$:/huwiki/abc/recording-sync/Fra%20YouTube'))['file-offset'],kept);await picture('youtube-written');
  }
  // Save as a tune with the video on YouTube. The card has everything, and the note is ready again.
  const card=title=>wiki.locator(`[data-tiddler-title="${title}"]`),keep=async(from,title)=>{await from.locator('.forge-score-save-open').click();await from.locator('.forge-score-save-form input[type=text]').fill(title);};
  {
   const bars=JSON.parse((await fields('$:/huwiki/abc/recording-sync/Fra%20YouTube'))['repertoire-audio-sync']);
   await keep(s,'Vores tube');assert.equal(await s.locator('.forge-score-save-form input[type=radio]').count(),0,'already on YouTube');await s.locator('.forge-score-save-form .forge-score-write').click();await card('Vores tube').locator('iframe').waitFor();await page.waitForTimeout(1000);
   const f=await fields('Vores tube');assert.match(f['repertoire-youtube'],/abcdefghijk$/);assert.deepEqual(JSON.parse(f['repertoire-audio-sync']),bars);assert.match(f['abc-source'],/^T:Vores tube$/m);assert.match(f['transcribed-state'],/file-offset/);
   assert.equal((await fields('$:/huwiki/abc/recording-sync/Fra%20YouTube')).title,undefined);
  }
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Start'}));await frame.waitForFunction(()=>window.fakeTube.gone);
  // The same with a video in the wiki, and then only what is on the card.
  await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Optag'}));s=wiki.locator('[data-tiddler-title="Optag"] .forge-score');await s.locator('.forge-score-bar').first().waitFor();
  await keep(s,'Mester Jakob · nummer');await s.locator('.forge-score-save-form .forge-score-write').click();await s.locator('.forge-score-problem').filter({hasText:/allerede|already/}).waitFor();await s.locator('.forge-score-save-form input[type=text]').fill('Klippet');await picture('save-tune');
  await s.locator('.forge-score-save-form .forge-score-write').click();await card('Klippet').locator('.forge-score video').waitFor();await page.waitForTimeout(1000);
  {
   const f=await fields('Klippet');assert.equal(f['repertoire-audio'],'Klip.mp4');assert.match(f['transcribed-state'],/from: 2/);const bars=await card('Klippet').locator('.forge-score-bar').count();
   await frame.evaluate(()=>{$tw.wiki.addTiddler({title:'$:/StoryList',list:'Start'});for(const t of $tw.wiki.filterTiddlers('[prefix[$:/huwiki/abc/recording-sync/Klippet]]'))$tw.wiki.deleteTiddler(t);});await page.waitForTimeout(300);
   await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Klippet'}));await card('Klippet').locator('.forge-score-bar').first().waitFor();await page.waitForTimeout(900);
   assert.equal(await card('Klippet').locator('.forge-score-bar').count(),bars);assert.deepEqual((await fields('Klippet'))['repertoire-audio-sync'],f['repertoire-audio-sync']);assert.equal((await fields('Klippet'))['transcribed-state'],f['transcribed-state']);
   assert.equal(await card('Klippet').locator('.forge-score-pencil,.forge-score-lane-edit,.forge-score-adjust:not(.forge-score-fine)').filter({visible:true}).count(),0);{const e=await pencil('Klippet');await e.locator('[data-edit="write"]').click();await e.locator('.forge-score-place').first().waitFor({state:'attached'});assert.ok(await e.locator('.forge-score-place, .forge-score-edit select').count()>1);await picture('tune-card');await putDown();await frame.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'Klippet'}));await card('Klippet').locator('.forge-score-bar').first().waitFor();assert.equal((await fields('Klippet'))['transcribed-state'],f['transcribed-state']);}
   // Another view of the card, and the mini mixer with the video.
   await card('Klippet').locator('.forge-score-views button').first().click();await frame.waitForFunction(()=>!document.querySelector('[data-tiddler-title="Klippet"] .forge-score')&&document.querySelector('.huwabc-mini-mixer-tab[title="Video"]'));
   await frame.evaluate(()=>document.querySelector('.huwabc-mini-mixer-tab[title="Video"]').click());
   await frame.evaluate(()=>{const v=document.querySelector('.huwabc-mini-mixer video');v.currentTime=5;return v.play();});await frame.waitForFunction(()=>document.querySelector('.huwabc-playing-note'));await picture('tune-mixer');await frame.evaluate(()=>document.querySelector('.huwabc-mini-mixer video').pause());
   // The side panel lists the tunes, and a download holds only them.
   await frame.evaluate(()=>[...document.querySelectorAll('.tc-sidebar-lists button')].find(b=>b.textContent==='AudioSuite').click());await frame.waitForFunction(()=>document.querySelector('.forge-score-side'));
   assert.ok((await frame.evaluate(()=>[...document.querySelectorAll('.forge-score-side li')].map(l=>l.textContent).join())).includes('Klippet'));
   const down=page.waitForEvent('download');await frame.evaluate(()=>[...document.querySelectorAll('.forge-score-side li')].find(l=>l.textContent.includes('Klippet')).querySelector('button').click());
   assert.deepEqual(JSON.parse(await readFile(await (await down).path(),'utf8')).map(t=>t.title).sort(),['Klip.mp4','Klippet']);
   // A recording and notes that lie apart, as after an import, are joined.
   await frame.evaluate(()=>{const t=$tw.wiki.getTiddler('Klippet').fields;$tw.wiki.addTiddler({title:'Løs.mp4',type:'video/mp4',text:$tw.wiki.getTiddlerText('Klip.mp4')});$tw.wiki.addTiddler({title:'Løs · transskription',tags:'ABC','abc-source':t['abc-source']});});
   const loose=wiki.locator('.forge-score-side-loose').filter({hasText:'Løs.mp4'});await frame.waitForFunction(()=>[...document.querySelectorAll('.forge-score-side-loose select')].some(x=>x.value==='Løs · transskription'));
   await frame.evaluate(()=>[...document.querySelectorAll('.forge-score-side-loose')].find(x=>x.textContent.includes('Løs.mp4')).querySelector('button').click());await frame.waitForFunction(()=>$tw.wiki.getTiddler('Løs · transskription').fields['repertoire-audio-sync'],null,{timeout:30000});
  }

  // Save, reopen from disk without network: timings and sound are inside.
  const download=page.waitForEvent('download');
  await frame.evaluate(()=>$tw.rootWidget.dispatchEvent({type:'tm-save-wiki'}));
  const file=join(dir,lang+'.html');await writeFile(file,await readFile(await (await download).path()));
  const saved=await browser.newPage({viewport:{width,height:900}});saved.on('pageerror',e=>errors.push('saved: '+e.message));
  await saved.context().setOffline(true);
  await saved.goto(pathToFileURL(file).href+'#Riff%20i%20A');
  const again=saved.locator('[data-tiddler-title="Riff i A"] .forge-score');await again.locator('.forge-score-bar').first().waitFor({timeout:20000});
  await saved.waitForFunction(()=>document.querySelector('.forge-score audio')?.duration>1);
  await again.locator('.forge-score-bar[data-measure="6"]').click({position:{x:14,y:45}});
  near(await saved.evaluate(()=>document.querySelector('.forge-score audio').currentTime),r[5].time,.4,'saved wiki');
  // The kept file is there again, with its bars.
  await saved.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[Din egen optagelse]]'}));
  await saved.waitForFunction(()=>document.querySelector('[data-tiddler-title="Din egen optagelse"] audio')?.duration>10);assert.match(await saved.locator('.forge-score-from').innerText(),/Min sang\.mp3/);
  // Without it, the wiki asks for the same file by name.
  await saved.evaluate(()=>{$tw.wiki.deleteTiddler('Min sang.mp3');$tw.wiki.addTiddler({title:'$:/StoryList',list:''});});await saved.waitForTimeout(600);
  await saved.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[Din egen optagelse]]'}));
  await saved.locator('.forge-score-drop').filter({hasText:'Min sang.mp3'}).waitFor();
  // An audio file beside the wiki: it plays at once, and is drawn after one choice.
  await writeFile(join(dir,'sang.mp3'),await readFile(join(root,'plugins/audiosuite-examples/src/boejede-toner.mp3')));
  await saved.evaluate(()=>{$tw.wiki.addTiddler({title:'Nabofil',text:'<$forge-audio-score tune="Bøjede toner · noder" src="./sang.mp3"/>'});$tw.wiki.addTiddler({title:'$:/StoryList',list:'Nabofil'});});
  const beside=saved.locator('[data-tiddler-title="Nabofil"] .forge-score');await beside.locator('.forge-score-bar').first().waitFor();
  await saved.waitForFunction(()=>document.querySelector('.forge-score audio')?.duration>20);
  await beside.locator('.forge-score-chooser input').setInputFiles(join(dir,'sang.mp3'));
  await beside.locator('.forge-score-adjust summary').first().click();
  await saved.waitForTimeout(800);await beside.locator('.forge-score-find').click();
  await beside.locator('.forge-score-message').filter({hasText:da?'Alle 8 takter':'All 8 bars'}).waitFor();
  await saved.context().setOffline(false);await saved.close();
  assert.deepEqual(errors,[]);
  console.log(lang,width+' px: click, follow, loop, speed, repeats, find, correct, overview, video, YouTube, edit notes and pitch, transcribe, record, cut, save and reopen OK','outside requests:',[...new Set(outside.map(x=>new URL(x).hostname))].join(', ')||'none');
  await page.close();
 }
}finally{await browser.close();server.close();await rm(dir,{recursive:true,force:true});}
