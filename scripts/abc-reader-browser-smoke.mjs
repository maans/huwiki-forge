/**
 * Touch-sized browser acceptance of ABC's shared distraction-free reader.
 * Test against the published-ready SilbaÄtno wiki assembled from the same
 * package used by Music Edition, not a mock score or a second player.
 */
import assert from "node:assert/strict";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";
const root=path.resolve(import.meta.dirname,"..");
const url=pathToFileURL(path.join(root,"editions/silba-atno-repertoire/index.html")).href;
const browser=await chromium.launch({
 executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",
 headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]
});
try{
 const context=await browser.newContext({viewport:{width:1180,height:820},hasTouch:true});
 await context.route("**/*",route=>route.request().url().startsWith("file:")?route.continue():route.abort());
 const page=await context.newPage();page.setDefaultTimeout(90000);
 const runtimeErrors=[];page.on("pageerror",e=>runtimeErrors.push(e.message));
 await page.goto(url,{waitUntil:"domcontentloaded",timeout:120000});
 await page.waitForFunction(()=>window.$tw&&$tw.rootWidget&&$tw.wiki);
 // Open the standalone widget directly, as in a music article.
 await page.evaluate(()=>{
  $tw.wiki.addTiddler(new $tw.Tiddler($tw.wiki.getTiddler('Låt från Dalarne'),{'music-template':'off',text:'<div class="huw-music-view"><section class="huw-music-media huw-music-media-abc"><div class="huw-music-section-label">ABC</div><$huwiki-abc tiddler=<<currentTiddler>>/></section></div>'}));
  $tw.wiki.addTiddler({title:'$:/StoryList',list:['Låt från Dalarne']});
 });
 const article=page.locator(".huw-music-media-abc>.huwabc-score.huwabc-standalone").first();
 await article.waitFor();
 assert.equal(await article.evaluate(el=>el.classList.contains("huwabc-minimal")),true);
 await article.locator(".huwabc-page-shell").waitFor();
 assert.equal(await article.locator(".huwabc-instrument-bar").count(),0,"No instrument toolbar in Normal");
 assert.equal(await article.locator(".huwabc-instrument-print").count(),0,"No PDF in Normal");
 assert.equal(await article.locator(".huwabc-page-toolbar").evaluate(el=>getComputedStyle(el).display),"none",
  "Zoom, pages configuration and stand toolbar should be hidden");
 assert.equal(await page.locator(".huw-music-media-abc>.huw-music-section-label")
  .evaluate(el=>getComputedStyle(el).display),"none","No redundant ABC heading");
 const sourceBefore=await page.evaluate(()=>$tw.wiki.getTiddler('Låt från Dalarne').fields['abc-source']);
 const reveal=article.getByRole('button',{name:'Vis afspilning og nodeværktøjer'});
 await reveal.waitFor({state:'visible'});
 await reveal.click();
 assert.ok(await article.getByRole('button',{name:'Udskriv',exact:true}).isVisible(),'The compact toolbar retains printing');
 const menu=article.getByRole('button',{name:'Stemmer og øvning'});
 await menu.click();
 assert.ok(await article.getByLabel('Stemme eller gruppe',{exact:true}).isVisible(),'The menu exposes the instrument choices');
 await article.getByRole('button',{name:'Rediger viste stemmer'}).click();
 const draft=page.locator('.huwabc-edit-frame');
 await draft.locator('textarea.huwabc-code').waitFor({state:'attached'});
 assert.equal(await draft.locator('textarea.huwabc-code').inputValue(),sourceBefore,'Editing opens the current music');
 const cancel=await page.evaluate(()=>$tw.wiki.getTiddlerText('$:/language/Buttons/Cancel/Hint'));
 await draft.getByRole('button',{name:cancel,exact:true}).click();
 await draft.waitFor({state:'detached'});
 await article.locator('.huwabc-page-shell').waitFor();
 assert.equal(await page.evaluate(()=>$tw.wiki.getTiddler('Låt från Dalarne').fields['abc-source']),sourceBefore,'Cancelling restores the compact reader and original notes');
 await page.goto(url,{waitUntil:"domcontentloaded",timeout:120000});
 await page.locator(".silba-home").waitFor();
 await page.getByRole("link",{name:"Åbn nodebogen"}).click();
 const book=page.locator('.huwrep-book').first();
 await book.locator('.huwabc-page-shell').waitFor();
 const heading=await book.locator('.huwrep-song-title-text').first().textContent();
 const original=await page.evaluate(title=>$tw.wiki.getTiddler(title)?.fields['abc-source'],heading);
 assert.ok(original,'Acceptance uses the existing original score');
 if(!await book.evaluate(el=>el.classList.contains('huwrep-book-fullscreen')))await book.locator('.huwrep-book-fullscreen-button').click();
 // One way out, in the toolbar. A second button took a whole row from the music.
 assert.equal(await book.getByRole('button',{name:/Luk fuldskærm/}).count(),1);assert.equal(await book.locator('.huwrep-book-fullscreen-button').isVisible(),true);
 const layout=await book.evaluate(el=>{const r=el.getBoundingClientRect(),h=el.querySelector('.huwrep-book-header').getBoundingClientRect(),s=el.querySelector('.huwrep-book-stage').getBoundingClientRect();return {width:r.width,height:r.height,header:h.height,gap:s.top-h.bottom,nested:el.querySelectorAll('.huwabc-reader-active').length};});
 assert.ok(Math.abs(layout.width-1180)<3&&Math.abs(layout.height-820)<3,JSON.stringify(layout));
 assert.ok(layout.header<=52&&Math.abs(layout.gap)<=2,'The book owns one compact toolbar');
 assert.equal(layout.nested,0,'No second fullscreen controller inside the book');
 await page.evaluate(title=>$tw.wiki.addTiddler(new $tw.Tiddler($tw.wiki.getTiddler(title),{'repertoire-youtube':'https://www.youtube.com/watch?v=8UNtQpMMSEM'})),heading);
 await book.locator('.huwrep-session-settings>summary').click();
 await book.locator('.huwrep-book-source').selectOption('youtube');
 const video=page.locator('iframe.huwrep-youtube-frame');
 await video.waitFor({state:'attached'});
 assert.doesNotMatch(await video.getAttribute('src'),/autoplay=1/,'Selecting the video source does not start playback');
 await book.getByRole('button',{name:'Afspil · YouTube',exact:true}).click();
 await video.waitFor({state:'attached'});
 assert.equal(await book.locator('.huwabc-score').count(),0,'No hidden ABC player continues behind YouTube');
 assert.ok(await book.evaluate(el=>el.classList.contains('huwrep-book-fullscreen')),'View changes preserve fullscreen');
 await book.locator('.huwrep-session-settings>summary').click();
 await book.locator('.huwrep-book-source').selectOption('');
 await book.locator('.huwabc-page-shell').waitFor();
 assert.equal(await video.count(),0,'Switching back unloads the video');
 assert.equal(await page.evaluate(title=>$tw.wiki.getTiddler(title).fields['abc-source'],heading),original,'Video choices leave ABC music unchanged');
 assert.deepEqual(runtimeErrors,[]);
 console.log('Compact score tools, native draft editor, fullscreen book and ABC/YouTube source changes verified');
 await context.close();
}finally{await browser.close();}
