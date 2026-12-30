import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const base=path.resolve('.print-fixture');
const server=createServer(async(req,res)=>{try{const file=path.resolve(base,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(base+path.sep))throw Error('path');res.setHeader('Content-Type','text/html');res.end(await readFile(file));}catch(e){res.statusCode=404;res.end('Not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
await mkdir('test-results/printing',{recursive:true});let page;
try{
 const context=await browser.newContext({viewport:{width:1024,height:768}});
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 page=await context.newPage();page.setDefaultTimeout(45000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/wiki/bjarke/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.$tw&&$tw.rootWidget);
 const original=await page.evaluate(()=>JSON.stringify($tw.wiki.getTiddler('I Left My Heart in San Francisco').fields));
 // Exercise the real transport/cursor with silent buffers, without external samples.
 await page.evaluate(()=>{
  const A=$tw.modules.execute('$:/plugins/huwiki/abc/vendor/abcjs.js');let buffer;
  window.renderedPrograms=[];
  A.synth.CreateSynth=class{
   async init(opts){this.ctx=opts.audioContext;
    for(const track of opts.sequence?.tracks||[]){
     const notes=track.filter(event=>event.cmd==='note');
     if(notes.length>1&&notes.every(note=>note.instrument===notes[0].instrument))window.renderedPrograms.push(notes[0].instrument);
    }
    return {};
   }
   async prime(){}
   getAudioBuffer(){return buffer||(buffer=this.ctx.createBuffer(1,8000*200,8000));}
  };
  $tw.wiki.addTiddler({title:'$:/StoryList',list:['I Left My Heart in San Francisco']});
 });
 const reader=page.locator('.huwabc-ensemble-reader');await reader.locator('.bb-reader-page svg').first().waitFor();
 async function controls(){const reveal=reader.getByRole('button',{name:'Vis betjening',exact:true});if(await reveal.isVisible())await reveal.click();}
 await controls();
 const layout=reader.getByLabel('Visning',{exact:true}),options=reader.locator('.huwabc-ensemble-options');
 if(!await layout.isVisible())await reader.locator('.huwabc-ensemble-options-button').click();
 await layout.selectOption('flow');
 if(await options.evaluate(n=>n.open))await reader.locator('.huwabc-ensemble-options-button').click();
 const strip=reader.locator('.bb-horizontal');
 for(const width of [1024,834]){
  await page.setViewportSize({width,height:768});
  const geometry=await strip.evaluate(n=>{const frame=n.querySelector('.bb-reader-page'),svg=frame.querySelector('svg');return {frame:frame.getBoundingClientRect().height,svg:svg.getBoundingClientRect().height,voices:n.querySelectorAll('.abcjs-voice-name').length,height:n.clientHeight,scrollHeight:n.scrollHeight,width:n.clientWidth,scrollWidth:n.scrollWidth};});
  assert.equal(geometry.voices,17,'All seventeen part names exist in the rolling system');
  assert.ok(Math.abs(geometry.frame-geometry.svg)<2,'The wide SVG has a full-height containing block');
  assert.ok(geometry.scrollHeight>geometry.height+100,'Lower staves are reachable vertically');
  assert.ok(geometry.scrollWidth>geometry.width*5,'The complete arrangement scrolls horizontally');
  await strip.evaluate(n=>{n.scrollTop=n.scrollHeight;n.scrollLeft=0;});
  assert.equal(await strip.evaluate(n=>{const r=n.getBoundingClientRect(),last=[...n.querySelectorAll('.abcjs-voice-name')].at(-1).getBoundingClientRect();return last.top<r.bottom&&last.bottom>r.top;}),true,'The bottom instrument is visible after a vertical scroll');
 }
 await controls();await reader.getByRole('button',{name:'Nodepult',exact:true}).click();
 await controls();await reader.getByRole('button',{name:'Afspil',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.huwabc-ensemble-reader').dataset.audioState==='playing');
 const mixer=page.locator('.huwabc-mini-mixer:not([hidden])');await mixer.waitFor();
 // The movable mixer may cover the bass cue. Drag it to the right while
 // playback starts, before the moving fourth measure reaches the click point.
 const panel=await mixer.boundingBox(),header=await mixer.locator('.huwabc-mini-mixer-header').boundingBox();
 assert.ok(panel&&header,'The draggable mixer is visible');
 const targetLeft=await page.evaluate(width=>innerWidth-width-4,panel.width);
 await page.mouse.move(header.x+3,header.y+header.height/2);await page.mouse.down();
 await page.mouse.move(header.x+3+targetLeft-panel.x,header.y+header.height/2,{steps:5});await page.mouse.up();
 await strip.evaluate(n=>{n.scrollTop=n.scrollHeight;});const held=await strip.evaluate(n=>n.scrollTop);
 await page.waitForFunction(()=>Number(document.querySelector('.huwabc-ensemble-reader').dataset.playingMeasure)>=4,{},{timeout:20000});
 assert.ok(await strip.evaluate(n=>n.scrollLeft)>0,'The cursor advances the strip horizontally');
 assert.ok(Math.abs(await strip.evaluate(n=>n.scrollTop)-held)<2,'Playback preserves the chosen lower staves');
 const cueSelector='.abcjs-mm3.abcjs-v15.abcjs-note,.abcjs-mm3.abcjs-v15.abcjs-rest';
 // Read the moving notation's position and foreground hit in the same frame,
 // then click it immediately instead of waiting for a stationary SVG element.
 const cue=await strip.evaluate((surface,selector)=>{
  const note=surface.querySelector(selector);if(!note)return null;
  const r=note.getBoundingClientRect(),v=surface.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  return {x,y,noteBox:{x:r.x,y:r.y,width:r.width,height:r.height},viewBox:{x:v.x,y:v.y,width:v.width,height:v.height},scrollLeft:surface.scrollLeft,scrollTop:surface.scrollTop,inside:r.x>v.x&&r.right<v.right&&r.y>v.y+60&&r.bottom<v.bottom,foreground:!!document.elementFromPoint(x,y)?.closest('.bb-horizontal')};
 },cueSelector);
 assert.ok(cue&&cue.inside,'The fourth-measure bass cue is inside the visible score: '+JSON.stringify(cue));
 assert.equal(cue.foreground,true,'The dragged mixer leaves the cue point unobstructed');
 await page.mouse.click(cue.x,cue.y);
 assert.equal(await reader.getAttribute('data-audio-state'),'paused','The first score click silently cues and pauses playback');
 assert.equal(Number(await reader.getAttribute('data-playing-measure')),4,'The clicked fourth measure becomes the playback position');
 assert.equal(await mixer.isVisible(),true,'Cueing the score keeps the transport visible');
 await mixer.locator('.huwabc-mini-mixer-play').click();
 await page.waitForFunction(()=>document.querySelector('.huwabc-ensemble-reader').dataset.audioState==='playing');
 await mixer.getByRole('tab',{name:'Stemmer',exact:true}).click();
 const bass=mixer.locator('[data-part="BASS"]'),sound=bass.locator('button.huwabc-mini-mixer-instrument');
 assert.equal(await sound.textContent(),'Bass');
 const levels=await bass.locator('input[type=range]').inputValue(),mode=await bass.locator('.huwabc-mini-mixer-mode').textContent();
 await sound.click();const programs=page.getByRole('listbox',{name:'Instrumentlyd · Bass',exact:true});
 const chosen=()=>programs.locator('[role=option][aria-selected=true]').getAttribute('data-value'),focused=()=>page.evaluate(()=>document.activeElement.dataset.value);
 assert.equal(await chosen(),'32','Opens on the acoustic bass sound');assert.equal(await focused(),'32');
 await page.keyboard.press('ArrowDown');assert.equal(await focused(),'33');
 await page.keyboard.press('Escape');await sound.click();
 assert.equal(await chosen(),'32','Escape leaves the playing sound unchanged');
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>window.renderedPrograms.includes(33));
 const saved=await page.evaluate(()=>JSON.parse($tw.wiki.getTiddlerText('I Left My Heart in San Francisco — mixerindstillinger')).voices.BASS);
 assert.equal(saved.instrument,33);assert.equal(saved.volume,Number(levels));
 assert.equal(await bass.locator('.huwabc-mini-mixer-mode').textContent(),mode);
 assert.equal(await sound.textContent(),'Bass','The instrument name identifies the written part');
 assert.equal(await reader.getAttribute('data-audio-state'),'playing','Switching bass sound preserves the running transport');
 await mixer.getByRole('tab',{name:'Akkompagnement',exact:true}).click();
 await mixer.locator('.huwabc-mini-mixer-play').click();
 await controls();await reader.getByRole('button',{name:'Tilbage',exact:true}).click();
 await page.evaluate(()=>{$tw.wiki.setText('$:/state/sidebar','text',null,'yes');window.scrollTo(0,0);});
 if(await mixer.locator('.huwabc-mini-mixer-detach').innerText()==='I sidepanel')await mixer.locator('.huwabc-mini-mixer-detach').click();
 await page.waitForFunction(()=>{const n=document.querySelector('.huwabc-mini-mixer');return !n.classList.contains('huwabc-mini-mixer--floating')&&!n.hidden;});
 await page.evaluate(()=>{$tw.wiki.setText('$:/state/sidebar','text',null,'no');});
 await page.waitForFunction(()=>{const n=document.querySelector('.huwabc-mini-mixer');return n.classList.contains('huwabc-mini-mixer--floating')&&!n.hidden;});
 assert.equal(await mixer.getByRole('tab',{name:'Akkompagnement',exact:true}).getAttribute('aria-selected'),'true','Moving out of a hidden sidebar preserves the selected tab');
 await page.locator('.tc-show-sidebar-btn').click();assert.equal(await mixer.isVisible(),true);
 await mixer.locator('.huwabc-mini-mixer-detach').click();
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
 await page.waitForFunction(()=>{const n=document.querySelector('.huwabc-mini-mixer'),r=n.getBoundingClientRect();return n.classList.contains('huwabc-mini-mixer--floating')&&!n.hidden&&r.top>=0&&r.bottom<=innerHeight+2;});
 await page.screenshot({path:'test-results/printing/flow-mixer.png'});
 await mixer.locator('.huwabc-mini-mixer-close').click();assert.equal(await page.locator('.huwabc-mini-mixer').isVisible(),false,'Explicit close still works');
 assert.equal(await page.evaluate(()=>JSON.stringify($tw.wiki.getTiddler('I Left My Heart in San Francisco').fields)),original,'View and mixer actions preserve the score');
 assert.deepEqual(errors,[]);console.log('Rolling full score, vertical scrolling during playback, persistent mixer and sidebar transitions passed');
 await context.close();
}catch(error){if(page){await page.screenshot({path:'test-results/printing/flow-mixer-failure.png',fullPage:true});console.log((await page.locator('body').innerText()).slice(0,4000));}throw error;}
finally{await browser.close();await new Promise(r=>server.close(r));}
