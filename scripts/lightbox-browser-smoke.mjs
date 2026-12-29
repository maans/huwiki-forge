// node scripts/lightbox-browser-smoke.mjs [screenshot dir]
// A wiki file and its media in one folder, opened from disk without any server.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL('../',import.meta.url),read=x=>readFile(new URL(x,root),'utf8'),shots=process.argv[2];
const dir=await mkdtemp(path.join(os.tmpdir(),'lightbox-')),svg=c=>`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="${c}"/></svg>`;
await writeFile(path.join(dir,'Hvalen æøå.svg'),svg('#15584c'));await writeFile(path.join(dir,'Skib.svg'),svg('#b45309'));
const wav=Buffer.alloc(44+16000);wav.write('RIFF',0);wav.writeUInt32LE(36+16000,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40);await writeFile(path.join(dir,'Lyd.wav'),wav);
const plugins=await Promise.all(['plugins/lightbox/dist/plugin.json','plugins/photo-gallery/dist/plugin.json','plugins/lightbox-forge/dist/plugin.json','languages/da-DK/plugin.json'].map(async x=>JSON.parse(await read(x))));
const tiddlers=[...plugins,{title:'$:/language',text:'$:/languages/da-DK'},{title:'$:/DefaultTiddlers',text:'Side'},
 {title:'Hvalen',type:'image/svg+xml',text:'',_canonical_uri:'./'+encodeURIComponent('Hvalen æøå.svg'),caption:"''Hvalen'' i havnen"},
 {title:'Et skib',type:'image/svg+xml',text:'',_canonical_uri:'./Skib.svg'},{title:'Inde i wikien',type:'image/svg+xml',text:svg('#224488')},
 {title:'Lyd',type:'audio/wav',text:'',_canonical_uri:'./Lyd.wav'},{title:'Fra Drev',type:'audio/mpeg',text:'',_canonical_uri:'https://drive.google.com/file/d/ExampleFile12345/preview'},
 {title:'Side',text:'[img width=200 [Hvalen]] [img width=200 [Et skib]] [img width=200 [Inde i wikien]] [img width=50 class="no-lightbox" [Et skib]] <$button class="knap">[img width=30 [Hvalen]]</$button>\n\n{{Lyd}}\n\n{{Fra Drev}}'}];
const html=(await read('core/empty.html')).replace(/(<script class="tiddlywiki-tiddler-store" type="application\/json">\[)/,(_,x)=>x+tiddlers.map(t=>JSON.stringify(t).replace(/</g,'\\u003C')).join(',')+',');
await writeFile(path.join(dir,'wiki.html'),html);
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']}),page=await browser.newPage(),errors=[];let done=0;const ok=t=>console.log('ok',++done,'-',t);
page.on('pageerror',e=>errors.push(e.message));
await page.route(/^https?:/,r=>r.fulfill({contentType:'text/html',body:'<p>Drev</p>'}));
await page.goto(pathToFileURL(path.join(dir,'wiki.html')).href);
const frame=page.locator('[data-tiddler-title="Side"]'),box=page.locator('.tc-lightbox'),imgs=frame.locator('.tc-tiddler-body img');
await page.waitForFunction(()=>[...document.querySelectorAll('[data-tiddler-title="Side"] .tc-tiddler-body img')].every(i=>i.naturalWidth>0));
await page.waitForFunction(()=>document.querySelector('audio').duration===1);
assert.equal(await frame.locator('iframe').getAttribute('src'),'https://drive.google.com/file/d/ExampleFile12345/preview');
ok('images and audio from the same folder, and a Drive preview frame, without a server');
await imgs.nth(3).click();await frame.locator('.knap img').click();await page.waitForTimeout(300);assert.equal(await box.count(),0);
ok('no-lightbox and images in buttons are left alone');
const number=()=>page.locator('.tc-lightbox-counter').textContent(),at=n=>page.waitForFunction(n=>{const t=document.querySelector('.tc-lightbox-track');return t&&Math.abs(t.scrollLeft-(n-1)*t.clientWidth)<2;},n);
await imgs.nth(1).click();await box.waitFor();assert.equal(await number(),'2 / 3');await at(2);
await page.locator('.tc-lightbox-close').waitFor();assert.equal(await page.locator('.tc-lightbox-close').getAttribute('aria-label'),'Luk');
await page.keyboard.press('ArrowRight');await at(3);assert.equal(await number(),'3 / 3');
await page.locator('.tc-lightbox-previous').click();await at(2);await page.locator('.tc-lightbox-previous').click();await at(1);
await page.waitForTimeout(400);if(shots)await page.screenshot({path:path.join(shots,'lightbox-da.png')});
assert.equal((await page.locator('[data-lightbox-index="1"] .tc-lightbox-caption strong').textContent()),'Hvalen');
await page.keyboard.press('Escape');await box.waitFor({state:'detached'});
ok('click opens at that image; keys and buttons move smoothly on this TiddlyWiki version; Danish texts and caption');
await page.evaluate(()=>$tw.wiki.addTiddler({title:'$:/language',text:'$:/languages/en-GB'}));
await page.evaluate(()=>$tw.rootWidget.dispatchEvent({type:'tm-huwiki-lightbox',param:'Side'}));await box.waitFor();assert.equal(await page.locator('.tc-lightbox-close').getAttribute('aria-label'),'Close');
await page.keyboard.press('Escape');await box.waitFor({state:'detached'});
await page.evaluate(()=>$tw.wiki.addTiddler({title:'$:/config/huwiki/lightbox/click',text:'no'}));await imgs.nth(0).click();await page.waitForTimeout(300);assert.equal(await box.count(),0);
ok('English, message for a button, and the switch');
await page.evaluate(()=>{$tw.wiki.addTiddler({title:'$:/language',text:'$:/languages/da-DK'});$tw.wiki.addTiddler({title:'$:/StoryList',list:['$:/plugins/huwiki/lightbox/readme','$:/plugins/tiddlywiki/lightbox/builder']});});
await page.getByText('Klik på et billede i en tiddler').waitFor();await page.getByText('Vælg billeder og indstillinger').waitFor();if(shots){await page.waitForTimeout(500);await page.screenshot({path:path.join(shots,'lightbox-vejledning.png'),fullPage:true});}
ok('Danish guide and Danish builder');
assert.deepEqual(errors,[]);await browser.close();console.log('PASS',done);
