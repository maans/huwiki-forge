/** A set must give every arrangement's size-contained viewport real height.
 * CHROME_BIN=/path/to/chrome node scripts/repertoire-arrangement-fullscreen-browser-smoke.mjs [wiki.html]
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 const root=path.resolve(import.meta.dirname,'..');
 await page.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(root,'editions/silba-atno-repertoire/index.html'))).href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.$tw?.wiki&&$tw.rootWidget);
 await page.evaluate(()=>{
  const w=$tw.wiki,title='Arrangement viewport test',alt=title+' source',set='Arrangement viewport set',item='Arrangement viewport item';
  const abc='X:1\nT:Viewport fixture\nM:4/4\nL:1/4\nK:C\n"C"C D E F|"G"G A B c|\nw: One two three four five six sev-en';
  const views=[{id:'notation',kind:'notation',label:'Noder',abcSource:alt},{id:'lyrics',kind:'lyrics',label:'Tekst med akkorder',abcSource:alt},{id:'chords',kind:'chords',label:'Akkordskema',abcSource:alt}];
  w.addTiddler({title:alt,'abc-source':abc});
  w.addTiddler({title,'repertoire-kind':'piece','abc-source':abc,'repertoire-song-views':JSON.stringify(views),'repertoire-song-default-view':'notation'});
  w.addTiddler({title:item,'repertoire-kind':'orchestra-item','music-title':title});
  w.addTiddler({title:set,'repertoire-kind':'setlist',name:set,list:[item]});
  w.setText('$:/config/huwiki/repertoire/ViewMenu','text',null,'direct');
  w.addTiddler({title:'Arrangement viewport reader',text:'<$huwiki-repertoire-book setlist="'+set+'" fullscreen="yes"/>'});
  w.addTiddler({title:'$:/StoryList',list:['Arrangement viewport reader']});
 });
 const book=page.locator('.huwrep-book-fullscreen').first();
 await book.locator('.huwrep-book-song').waitFor();
 for(const role of ['notation','lyrics','chords','notation']){
  const select=book.locator('.huwrep-book-source');
  await select.evaluate((n,role)=>{n.value=role;n.dispatchEvent(new Event('change',{bubbles:true}));},role);
  for(const width of [1440,768]){
   await page.setViewportSize({width,height:940});
   await book.locator('.huwabc-page-viewport').waitFor({state:'visible'});
   const info=await book.evaluate(e=>{
    const rect=n=>n.getBoundingClientRect();
    const stage=e.querySelector('.huwrep-book-stage'),view=e.querySelector('.huwabc-page-viewport');
    const btn=e.querySelector('.huwrep-open-projector'),icon=btn.querySelector('svg');
    return {stage:rect(stage).height,viewport:rect(view).height,icon:rect(icon).width,label:btn.getAttribute('aria-label'),visibleText:btn.textContent.trim()};
   });
   assert.ok(info.viewport>100&&info.viewport>=info.stage-80,JSON.stringify({role,width,...info}));
   assert.ok(info.icon>=18&&info.label&&!info.visibleText,'Projector must always be an accessible icon: '+JSON.stringify(info));
  }
 }
 console.log('Verified fullscreen set arrangement viewport and fixed projector icon at desktop and tablet widths');
} finally {await browser.close();}
