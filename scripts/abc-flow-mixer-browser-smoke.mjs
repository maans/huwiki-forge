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
 await strip.evaluate(n=>{n.scrollTop=n.scrollHeight;});const held=await strip.evaluate(n=>n.scrollTop);
 await page.waitForFunction(()=>Number(document.querySelector('.huwabc-ensemble-reader').dataset.playingMeasure)>=4,{},{timeout:20000});
 assert.ok(await strip.evaluate(n=>n.scrollLeft)>0,'The cursor advances the strip horizontally');
 assert.ok(Math.abs(await strip.evaluate(n=>n.scrollTop)-held)<2,'Playback preserves the chosen lower staves');
 const mixer=page.locator('.huwabc-mini-mixer:not([hidden])');await mixer.waitFor();
 // The notation moves continuously: click a visible bass note directly without
 // waiting for Playwright's stationary-element check to settle.
 const cue=await strip.locator('.abcjs-mm3.abcjs-v15.abcjs-note,.abcjs-mm3.abcjs-v15.abcjs-rest').first().boundingBox(),viewport=await strip.boundingBox();
 assert.ok(cue&&viewport&&cue.x>viewport.x&&cue.x+cue.width<viewport.x+viewport.width&&cue.y>viewport.y+60&&cue.y+cue.height<viewport.y+viewport.height,'The fourth-measure bass cue is inside the visible score');
 const point={x:cue.x+cue.width/2,y:cue.y+cue.height/2};
 assert.equal(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('.bb-horizontal'),point),true,'The cue point is not covered by the floating mixer');
 await page.mouse.click(point.x,point.y);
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
 assert.equal(await programs.inputValue(),'32','Opens on the acoustic bass sound');
 await programs.press('ArrowDown');assert.equal(await programs.inputValue(),'33');
 await programs.press('Escape');await sound.click();
 assert.equal(await programs.inputValue(),'32','Escape leaves the playing sound unchanged');
 await programs.press('ArrowDown');await programs.press('Enter');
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
