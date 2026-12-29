// Use an installed Chrome, ordinary file permissions and a silent synthetic MP3.
import {chromium} from 'playwright-core';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const dir=await mkdtemp(join(tmpdir(),'forge-audio-'));
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const plugins=await Promise.all(['audiosuite','audiosuite-forge'].map(async p=>JSON.parse(await read('plugins/'+p+'/staging/plugin.json'))));
const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 console.log(await browser.version());
 execFileSync(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-f','lavfi','-i','anullsrc=r=44100:cl=mono','-t','4',join(dir,'fil.mp3')]);
 for(const da of [true,false]){
  const page=await browser.newPage(),errors=[],requests=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort();});
  const instructions=da?
   "Læg en kopi af en kort MP3 i samme mappe som wikien, og kald kopien `fil.mp3`. Genåbn wikien. Vælg den samme fil nedenfor for at se bølgeformen.":
   "Put a copy of a short MP3 beside the wiki, name the copy `fil.mp3` and reopen the wiki. Choose the same file below to show the waveform.";
  const tip=da?
   "Træk markørerne, og vælg ''Afspil'' eller ''Gentag''. Brug wikiens Gem-knap til at hente en ny kopi med dine tidskoder. Lyden bliver i sin egen fil.":
   "Drag the handles and choose ''Play'' or ''Loop''. Save the wiki to download a new copy with your timecodes. The audio stays in its own file.";
  const data=[...plugins,{title:'$:/SiteTitle',text:'AudioSuite'},{title:'$:/SiteSubtitle',text:da?'Lokal prøve uden AI':'Local trial without AI'},
   {title:'Note',text:instructions+'\n\n<$forge-audio src="./fil.mp3"/>\n\n'+tip,'start-seconds':'0.125','end-seconds':'2.875'},{title:'$:/DefaultTiddlers',text:'Note'}];
  if(da)data.push(JSON.parse(await read('languages/da-DK/plugin.json')),{title:'$:/language',text:'$:/languages/da-DK'});
  const html=(await read('core/empty.html')).replace(/(<script class="tiddlywiki-tiddler-store" type="application\/json">\[)/,(_,x)=>x+data.map(t=>JSON.stringify(t).replace(/</g,'\\u003C')).join(',')+',');
  await writeFile(join(dir,'wiki.html'),html);
  await page.goto(pathToFileURL(join(dir,'wiki.html')).href);
  const scope=page.locator('[data-tiddler-title="Note"] section').first();
  try{
   const player=scope.locator('audio');
   await player.evaluate(async el=>{el.muted=true;await el.play();});
   await page.waitForFunction(()=>document.querySelector('section audio')?.currentTime>0.1);
   await player.evaluate(el=>el.pause());
   await scope.locator('input[type=file]').setInputFiles(join(dir,'fil.mp3'));
   await scope.getByText(da?'▶ Afspil':'▶ Play',{exact:true}).waitFor();
   const display=scope.locator('.AudioSuite-waveform-editor__readout');
   assert.match(await display.innerText(),/00:00.125.*00:02.875/);
   await page.waitForFunction(()=>{const c=$tw.modules.execute('$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/audio-cache.js');return Object.values(c.waveformCache).some(v=>v.peaks?.length&&v.audioBuffer?.duration>3);});
   await scope.locator('canvas').first().press('ArrowRight');
   await page.waitForFunction(()=>$tw.wiki.getTiddler('Note').fields['start-seconds']==='1.125');
   const fields=await page.evaluate(()=>JSON.parse(JSON.stringify($tw.wiki.getTiddler('Note').fields)));
   assert.equal(fields['end-timecode'],'00:02.875');
   assert.equal(fields['start-timecode'],'00:01.125');
   assert.doesNotMatch(JSON.stringify(fields),/blob:|data:audio/);
   const download=page.waitForEvent('download');
   await page.evaluate(()=>$tw.rootWidget.dispatchEvent({type:'tm-save-wiki'}));
   const saved=await readFile(await (await download).path(),'utf8');
   assert.ok(saved.includes('00:01.125'));
   assert.ok(!saved.includes('blob:null/'));
   await writeFile(join(dir,'saved.html'),saved);
   await page.goto(pathToFileURL(join(dir,'saved.html')).href);
   await scope.locator('input[type=file]').setInputFiles(join(dir,'fil.mp3'));
   await display.waitFor();
   assert.match(await display.innerText(),/00:01.125.*00:02.875/);
   assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
   console.log(da?'da':'en','local playback, decoded waveform, persisted selection OK');
  }catch(e){console.error(errors,(await page.locator('body').innerText()).slice(-450));throw e;}
  if(da&&process.argv[2])await writeFile(process.argv[2],html,{flag:'wx'});
  await page.close();
 }
 // A new note without times, a Danish name in decomposed form, a narrow screen
 // and a missing neighbour file. file.name is supplied as macOS may report it.
 const html=await readFile(join(dir,'wiki.html'),'utf8');
 const page=await browser.newPage({viewport:{width:390,height:800}});
 page.setDefaultTimeout(6000);
 await writeFile(join(dir,'ny.html'),html.replace('"start-seconds":"0.125","end-seconds":"2.875"','"x":"y"').replaceAll('./fil.mp3','./blå.mp3'));
 await page.goto(pathToFileURL(join(dir,'ny.html')).href);
 const scope=page.locator('[data-tiddler-title="Note"] section').first();
 await scope.getByText('The audio file was not found',{exact:false}).waitFor();
 await scope.locator('input[type=file]').setInputFiles({name:'blå.mp3'.normalize('NFD'),mimeType:'audio/mpeg',buffer:await readFile(join(dir,'fil.mp3'))});
 await scope.locator('.AudioSuite-waveform-editor__readout').filter({hasText:/00:00 → 00:04/}).waitFor();
 const saved=()=>page.evaluate(()=>$tw.wiki.getTiddler('Note').fields['end-seconds']);
 assert.equal(await saved(),undefined);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await scope.locator('canvas').first().scrollIntoViewIfNeeded();
 const box=await scope.locator('canvas').first().boundingBox();
 await page.mouse.move(box.x+box.width-3,box.y+90);await page.mouse.down();
 await page.mouse.move(box.x+box.width/2,box.y+90,{steps:6});await page.mouse.up();
 await page.waitForFunction(()=>$tw.wiki.getTiddler('Note').fields['end-seconds']);
 assert.ok(Math.abs(Number(await saved())-2)<0.1);
 console.log('new note, decomposed name, narrow screen, missing file OK');
 await page.close();
}finally{await browser.close();await rm(dir,{recursive:true,force:true});}
