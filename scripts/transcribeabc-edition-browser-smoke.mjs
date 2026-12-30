// Follows the beginner's route in the TranscribeABC Edition in an installed Chrome.
// CHROME=/path/to/chrome node scripts/transcribeabc-edition-browser-smoke.mjs [folder for pictures]
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url)),pictures=process.argv[2];
const types={'.html':'text/html;charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 let path=decodeURIComponent(new URL(req.url,'http://x').pathname);if(path.endsWith('/'))path+='index.html';
 try{const body=await readFile(join(root,normalize(path)));res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(body);}catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port,truth=JSON.parse(await readFile(join(root,'plugins/transcribeabc-examples/src/truth.json'),'utf8'));
const tunes=Object.fromEntries(JSON.parse(await readFile(join(root,'plugins/transcribeabc-examples/src/tunes.json'),'utf8')).map(t=>[t.id,t.abc]));
// Only the notes: no headers, line breaks or spaces.
const notes=abc=>abc.split('\n').filter(l=>l&&!/^\w:/.test(l)).join('').replace(/\s/g,'');
const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required']});
try{
 for(const [lang,width] of [['en',1280],['da',390]]){
  const da=lang==='da',page=await browser.newPage({viewport:{width,height:1000}}),errors=[],outside=[];
  page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  await page.route(u=>u.hostname!=='127.0.0.1'&&/^https?:/.test(u.protocol),r=>{outside.push(r.request().url());return r.abort();});
  await page.goto(base+'/demo/?edition=transcribeabc&lang='+lang);
  const wiki=page.frameLocator('#wiki'),card=title=>wiki.locator(`[data-tiddler-title="${title}"]`),picture=async name=>{if(pictures)await page.screenshot({path:join(pictures,`transcribeabc-${lang}-${name}.png`)});};
  // The start page and a finished tune meet the visitor.
  await card('Canal Walk · finished').locator('.forge-score-bar').first().waitFor({timeout:60000});
  const frame=page.frames().find(f=>f.url().startsWith('blob:')),field=(title,name)=>frame.evaluate(([t,n])=>$tw.wiki.getTiddler(t)?.fields[n],[title,name]);
  const text=await card('TranscribeABC').innerText();assert.match(text,da?/Kom godt i gang/:/Get started/);assert.doesNotMatch(text,da?/Get started/:/[æøå]/i);
  await picture('start');
  assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'the page is not wider than the screen');
  // Every link on the route leads to something.
  const missing=await frame.evaluate(()=>['TranscribeABC','Canal Walk','Seven Steps','Slow Wave','Your first recording','Good results','Correct, practise and share'].flatMap(t=>$tw.wiki.filterTiddlers(`[[${t}]links[]]`)).filter(t=>!$tw.wiki.tiddlerExists(t)&&!$tw.wiki.isShadowTiddler(t)));
  assert.deepEqual(missing,[]);
  // Only the finished card plays when its bar is pressed.
  await card('Canal Walk · finished').locator('.forge-score-bar[data-measure="3"]').click({position:{x:14,y:45}});
  await frame.waitForFunction(x=>{const a=document.querySelector('.forge-score audio');return !a.paused&&Math.abs(a.currentTime-x)<.6;},truth['canal-walk'][2].time);
  await card('Canal Walk · finished').locator('.forge-score-play').click();
  const open=async title=>{await frame.evaluate(t=>$tw.wiki.addTiddler({title:'$:/StoryList',list:$tw.utils.stringifyList([t])}),title);const c=card(title);await c.locator('.forge-score').waitFor();await page.waitForTimeout(300);return c;};
  const written=async title=>{const side='$:/huwiki/abc/recording-sync/'+encodeURIComponent(title),draft=await field(side,'transcribed-tune');return field(draft,'abc-source');};
  const write=async title=>{const c=await open(title);await c.getByRole('button',{name:da?/Skriv noderne/:/Write the notes/}).click();await c.locator('.forge-score-bar').first().waitFor({timeout:60000});await page.waitForTimeout(300);await picture(title.toLowerCase().replace(' ','-'));return {c,abc:await written(title)};};
  for(const [title,id,meter] of [['Canal Walk','canal-walk','4/4'],['Seven Steps','seven-steps','(3+2+2)/8']]){
   const {c,abc}=await write(title);assert.equal(notes(abc),notes(tunes[id]),title);assert.ok(abc.includes('M:'+meter),abc);
   assert.equal(notes(await field(title+' · finished','abc-source')),notes(tunes[id]),title+' answer');
   if(id==='canal-walk'){
    await c.getByRole('button',{name:da?/Gem som nummer/:/Save as a tune/}).click();await c.locator('.forge-score-keep input').first().fill('My tune');
    await c.locator('.forge-score-keep').getByRole('button',{name:da?/Gem$/:/Save$/}).click();await card('My tune').locator('.forge-score-bar').first().waitFor();
    assert.equal(await field('My tune','repertoire-audio'),'Canal Walk · recording');
   }
  }
  {
   // The swaying tune is wrong at first, and right when every beat has been shown.
   const {c,abc}=await write('Slow Wave');assert.notEqual(notes(abc),notes(tunes['slow-wave']),'the first draft needs help');
   await c.locator('.forge-score-edit .forge-score-press select:visible').first().selectOption('beat');await c.getByRole('button',{name:da?'⏺ Tryk alle slag':'⏺ Tap every beat'}).click();
   const bars=truth['slow-wave'],beats=bars.flatMap((b,i)=>[0,1,2,3].map(q=>b.time+((bars[i+1]?.time??b.time+4)-b.time)*q/4));
   await frame.evaluate(times=>new Promise((done,fail)=>{const a=document.querySelector('.forge-score audio');let i=0;const end=setTimeout(()=>fail(Error('stopped at beat '+i)),60000);(function look(){while(i<times.length&&a.currentTime>=times[i]){(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',keyCode:32,bubbles:true,cancelable:true}));i++;}if(i===times.length){clearTimeout(end);done();}else setTimeout(look,4);})();}),beats);
   await picture('tapping');await page.keyboard.press('Escape');
   await frame.waitForFunction(()=>/beats: /.test($tw.wiki.getTiddler('$:/huwiki/abc/recording-sync/Slow%20Wave').fields.transcribe||''));await page.waitForTimeout(500);
   assert.equal(notes(await written('Slow Wave')),notes(tunes['slow-wave']),'right after the beats');await picture('slow-wave-right');
  }
  {
   // A lead sheet, without AI: melody, chord symbols, and then the bass as well.
   const {c,abc}=await write('Paper Boats'),chords=abc=>[...abc.matchAll(/"([^"]+)"/g)].map(m=>m[1]).join(' ');
   assert.equal(chords(abc),'G Em C D G/B C Am D7 G');assert.match(abc,/M:4\/4/);assert.match(abc,/K:G\n/);
   await c.locator('svg .abcjs-chord').first().waitFor();
   const pick=c.locator('.forge-score-edit label').filter({hasText:da?/^Skriv/:/^Write/}).locator('select').first(),started=Date.now();
   await pick.selectOption('both');await frame.waitForFunction(()=>/V:2 clef=bass/.test($tw.wiki.getTiddler($tw.wiki.getTiddler('$:/huwiki/abc/recording-sync/Paper%20Boats').fields['transcribed-tune']).fields['abc-source']));
   assert.ok(Date.now()-started<4000,'another choice does not listen again');assert.match(await written('Paper Boats'),/G,,4 D,4 \| E,4 B,,4 \| C,4 G,,4 \| D,4 A,,4/);await page.waitForTimeout(400);await picture('paper-boats-both');
   await pick.selectOption('bass');await frame.waitForFunction(()=>/K:G clef=bass/.test($tw.wiki.getTiddler($tw.wiki.getTiddler('$:/huwiki/abc/recording-sync/Paper%20Boats').fields['transcribed-tune']).fields['abc-source']));await page.waitForTimeout(400);await picture('paper-boats-bass');
   await pick.selectOption('');await frame.waitForFunction(()=>!/"G"/.test($tw.wiki.getTiddler($tw.wiki.getTiddler('$:/huwiki/abc/recording-sync/Paper%20Boats').fields['transcribed-tune']).fields['abc-source']),null,{timeout:30000});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[],'nothing is sent or fetched');
  console.log('PASS TranscribeABC Edition',lang,width+'px: finished tune, four examples, saving, no outside requests');
  await page.close();
 }
}finally{await browser.close();server.close();}
