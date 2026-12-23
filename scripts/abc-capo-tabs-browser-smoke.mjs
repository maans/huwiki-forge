import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {assembleHtml} from '../assembler/assemble.mjs';

const root=path.resolve(import.meta.dirname,'..');
const dir=path.join(root,'test-results/capo-tabs');await mkdir(dir,{recursive:true});
const source=['X:1','T:Capo and TAB acceptance','M:4/4','L:1/4','K:C',
 ...Array(4).fill('"C"e f g a | "F"b a g e | "G"d e f g | "C"e4 |')].join('\n').replace('\n\"C\"e','\n|:: \"C\"e')+' :|';
const pkg=JSON.parse(await readFile(path.join(root,'plugins/abc/dist/plugin.json'),'utf8'));
const danish=JSON.parse(await readFile(path.join(root,'languages/da-DK/plugin.json'),'utf8'));
const fixture=assembleHtml(await readFile(path.join(root,'core/empty.html'),'utf8'),[pkg,danish,
 {title:'$:/DefaultTiddlers',text:'Acceptance'},
 {title:'$:/language',text:'$:/languages/da-DK'},
 {title:'Test score','abc-source':source,'abc-accompaniment':'{"melody":true,"bass":"off","chords":"off","drums":"off"}'},
 {title:'Acceptance',text:'<$huwiki-abc tiddler="Test score" view="full" embedded="yes"/>'}
]);
const file=path.join(dir,'fixture.html');await writeFile(file,fixture);
if(process.argv.includes('--fixture-only')){console.log(file);process.exit(0);}
const {chromium}=await import('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1180,height:900}});page.setDefaultTimeout(30000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Also exercise the ordinary reader. A saved TAB must survive leaving the workshop,
 // including capo, sounding octave and the frets in the printable score.
 const music=JSON.parse(await readFile(path.join(root,'plugins/music/dist/plugin.json'),'utf8'));
 const exercise=path.join(dir,'workshop.html');
 await writeFile(exercise,assembleHtml(await readFile(path.join(root,'core/empty.html'),'utf8'),[
  pkg,music,danish,{title:'$:/language',text:'$:/languages/da-DK'},
  {title:'$:/DefaultTiddlers',text:'[[HUWiki Musik – Start]]'}
 ]));
 await page.goto(pathToFileURL(exercise).href);
 await page.locator('.huw-music-grips a').click();
 const workshop=page.locator('.huw-grip-workshop');
 await workshop.getByRole('combobox',{name:'Capo',exact:true}).selectOption('2');
 await workshop.getByRole('button',{name:'ABC og tabulatur',exact:true}).click();
 await workshop.getByText('Indtast streng:bånd og rytme → ABC',{exact:true}).click();
 await workshop.getByRole('button',{name:'Konvertér til ABC',exact:true}).click();
 const positions=async container=>{
  const digits=container.locator('[data-huwabc-tab-midi]');
  await digits.first().waitFor({state:'attached'});
  return digits.evaluateAll(nodes=>nodes.map(n=>[+n.dataset.huwabcTabString,+n.textContent,+n.dataset.huwabcTabMidi]));
 };
 const expected=[[3,0,57],[2,1,62],[1,0,66],[1,3,69]];
 await workshop.locator('.huw-grip-preview [data-huwabc-tab-midi="57"]').first().waitFor({state:'attached'});
 assert.deepEqual(await positions(workshop),expected);
 await workshop.getByRole('textbox',{name:'Titel ved gemning',exact:true}).fill('Capo roundtrip');
 await workshop.getByRole('button',{name:'Gem ABC-nodeark',exact:true}).click();
 const saved=page.locator('.tc-tiddler-frame[data-tiddler-title="Capo roundtrip"]');
 assert.deepEqual(await positions(saved),expected);
 assert.equal(await saved.locator('.huw-music-media-tab').count(),0);
 await saved.getByRole('button',{name:'Vis afspilning og nodeværktøjer',exact:true}).click();
 await saved.getByRole('button',{name:'Udskriv',exact:true}).click();
 const preview=page.locator('.huwabc-print-overlay');
 assert.deepEqual(await positions(preview),expected);
 assert.match(await preview.locator('.huwabc-print-header').innerText(),/Capo 2.*TAB/);
 await preview.getByRole('link',{name:'Gem PDF',exact:true}).waitFor({timeout:90000});
 assert.match(await preview.getByRole('link',{name:'Gem PDF',exact:true}).getAttribute('href'),/^blob:/);
 await preview.getByRole('button',{name:'Luk',exact:true}).click();
 await page.locator('.huw-music-home .huw-music-tabs').getByRole('button',{name:'Tabulatur',exact:true}).click();
 assert.equal(await page.locator('.huw-music-table').getByText('Capo roundtrip',{exact:true}).count(),1);
 console.log('Workshop to saved ABC, library and real TAB PDF with capo 2: passed');
 // Request the full embedded editor explicitly to exercise all three live selectors.
 await page.goto(pathToFileURL(file).href);
 const score=page.locator('.huwabc-paper');await score.locator('svg').first().waitFor();
 const instrument=page.getByRole('combobox',{name:'Instrumentnoder',exact:true});
 const capo=page.getByRole('combobox',{name:'Capo',exact:true});
 const tab=page.getByRole('combobox',{name:'Tabulaturinstrument',exact:true});
 assert.equal(await page.locator('.huwabc-instrument-select').count(),3);
 const svgCount=await score.locator('svg').count();
 const tabs=()=>score.locator('[data-huwabc-tab-midi]').evaluateAll(nodes=>nodes.map(n=>({midi:Number(n.dataset.huwabcTabMidi),string:Number(n.dataset.huwabcTabString),fret:Number(n.textContent)})));
 const tuning={guitar:[40,45,50,55,59,64],ukulele:[55,60,64,69],tenorbanjo:[48,55,62,69],irishbanjo:[43,50,57,64],mandolin:[55,62,69,76],banjo5:[67,50,55,59,62],charango:[67,72,64,69,76]};
 for(const preset of Object.keys(tuning)){
  await instrument.selectOption('c');await tab.selectOption(preset);
  for(const fret of [0,1,2,5,8]){
   await capo.selectOption(String(fret));await score.locator('[data-huwabc-tab-midi]').first().waitFor();
   const digits=await tabs();assert.ok(digits.length>30,preset+' capo '+fret+' missing notes');
   assert.deepEqual(digits.map(d=>d.midi),Array(4).fill([76,77,79,81,83,81,79,76,74,76,77,79,76]).flat(),preset+' capo '+fret+' changed the melody');
   for(const d of digits){
    assert.ok(Number.isInteger(d.fret)&&d.fret>=0&&d.fret<=24,JSON.stringify({preset,fret,d}));
    const index=tuning[preset].length-d.string,offset=preset==='banjo5'&&index===0?0:fret;
    if(preset==='banjo5')assert.notEqual(d.string,5,'this melody fits the four long strings');
    assert.equal(tuning[preset][index]+offset+d.fret,d.midi,JSON.stringify({preset,fret,d}));
   }
   assert.equal(await score.locator('svg').count(),svgCount,'TAB/capo must retain concert system breaks');
  }
 }
 for(const preset of ['guitar','tenorbanjo','irishbanjo','banjo5']){
  await capo.selectOption('0');await tab.selectOption(preset+'-low');
  const digits=await tabs();
  assert.deepEqual(digits.map(d=>d.midi),Array(4).fill([64,65,67,69,71,69,67,64,62,64,65,67,64]).flat());
  for(const d of digits){
   assert.ok(preset!=='banjo5'||d.string!==5);
   assert.equal(tuning[preset][tuning[preset].length-d.string]+d.fret,d.midi);
  }
 }
 // Wind view must not leak written transposition into fret numbering.
 await tab.selectOption('guitar');await instrument.selectOption('tenor');await capo.selectOption('2');
 for(const d of await tabs())assert.equal(tuning.guitar[6-d.string]+2+d.fret,d.midi);
 const audio=await page.evaluate(()=>{
  function find(w){if(w.title==='Test score'&&w._audioController)return w;for(const c of w.children||[]){const hit=find(c);if(hit)return hit;}}
  const widget=find($tw.rootWidget),shown=widget&&widget._audioController.visualObj;
  if(!shown)return {error:'Rendered player has no prepared tune'};
  const ABC=$tw.modules.execute('$:/plugins/huwiki/abc/vendor/abcjs.js'),acc=$tw.modules.execute('$:/plugins/huwiki/abc/accompaniment.js');
  const fields=$tw.wiki.getTiddler('Test score').fields,raw=ABC.parseOnly(fields['abc-source'])[0];
  acc.prepare(ABC,raw,fields['abc-source'],acc.read(fields),true,fields);
  const options={chordsOff:true};
  return {shown:JSON.stringify(shown.setUpAudio(options)),concert:JSON.stringify(raw.setUpAudio(options)),active:!!shown._huwabcRepeatPlayback};
 });
 assert.equal(audio.error,undefined,audio.error);assert.equal(audio.active,true,'fixture must exercise shared repeat playback');
 assert.equal(audio.shown,audio.concert,'Rendered TAB/capo must play the full concert arrangement');
 assert.equal(await page.locator('.huwabc-status.huwabc-error').count(),0);
 // Return to an ordinary guitar part before testing the real page/PDF path.
 await instrument.selectOption('c');await page.getByRole('button',{name:'Udskriv',exact:true}).click();
 await page.getByRole('dialog',{name:'Udskriftsvisning'}).waitFor();
 await page.getByRole('link',{name:'Gem PDF',exact:true}).waitFor({timeout:90000});
 assert.match(await page.locator('.huwabc-print-header').innerText(),/Capo 2.*Tab.*Guitar/);
 assert.ok(await page.locator('.huwabc-print-overlay [data-huwabc-tab-midi]').count()>30);
 await page.getByRole('button',{name:'Luk',exact:true}).click();
 await tab.selectOption('off');await capo.selectOption('0');
 assert.equal(await score.locator('[data-huwabc-tab-midi]').count(),0);
 assert.equal(await score.locator('svg').count(),svgCount);
 // Source and audio are still concert pitch after all of the UI changes.
 assert.equal(await page.evaluate(()=> $tw.wiki.getTiddlerText('Test score')||$tw.wiki.getTiddler('Test score').fields['abc-source']),source);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:path.join(dir,'controls.png'),fullPage:false});
 console.log('Three controls; seven tunings, capo 0/1/2/5/8, physical fret/pitch mapping, unchanged systems and real PDF: passed');
}catch(error){console.error(await pageDiagnostics());throw error;}finally{await browser.close();}
async function pageDiagnostics(){const pages=browser.contexts().flatMap(c=>c.pages());for(const p of pages){await p.screenshot({path:path.join(dir,'failure.png')}).catch(()=>{});return (await p.locator('body').innerText()).slice(-6000);}return '';}
