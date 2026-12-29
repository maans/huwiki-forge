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
const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required']});
const dir=await mkdtemp(join(tmpdir(),'forge-edition-'));
const near=(a,b,by,text)=>assert.ok(Math.abs(a-b)<=by,`${text||''} ${a} should be near ${b}`);
try{
 for(const [lang,width] of [['da',1280],['en',390]]){
  const da=lang==='da',page=await browser.newPage({viewport:{width,height:1000}}),errors=[],outside=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(u=>!['127.0.0.1'].includes(u.hostname)&&/^https?:/.test(u.protocol),r=>{outside.push(r.request().url());return r.abort();});
  await page.goto(base+'/demo/?edition=audiosuite&lang='+lang);
  const wiki=page.frameLocator('#wiki');
  await wiki.locator('.forge-score-bar').first().waitFor({timeout:45000});
  const frame=page.frames().find(f=>f.url().startsWith('blob:'));
  const open=async title=>{await frame.evaluate(t=>{$tw.wiki.addTiddler({title:'$:/StoryList',list:$tw.utils.stringifyList([t])});},title);const s=wiki.locator(`[data-tiddler-title="${title}"] .forge-score`);await s.locator('.forge-score-bar').first().waitFor();await frame.waitForFunction(()=>document.querySelector('.forge-score audio')?.duration>1);return s;};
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
  console.log(lang,width+' px: click, follow, loop, speed, repeats, find, correct, overview, save and reopen OK','outside requests:',[...new Set(outside.map(x=>new URL(x).hostname))].join(', ')||'none');
  await page.close();
 }
}finally{await browser.close();server.close();await rm(dir,{recursive:true,force:true});}
