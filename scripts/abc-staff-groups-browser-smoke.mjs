import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const base=path.resolve('.print-fixture'),server=createServer(async(req,res)=>{try{const file=path.resolve(base,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(base+path.sep))throw Error('path');res.setHeader('Content-Type',file.endsWith('.html')?'text/html':'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});let page;
try{
 page=await browser.newPage({viewport:{width:1180,height:850}});page.setDefaultTimeout(45000);
 await page.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());
 await page.goto(origin+'/wiki/bjarke/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.$tw&&$tw.rootWidget);
 // This test mounts a book outside the story tree; forward the normal wiki refresh event.
 await page.evaluate(()=>$tw.wiki.addEventListener('change',changes=>{if(window.groupBook&&groupBook.host.isConnected)groupBook.refresh(changes);}));
 async function mount(title){
  await page.evaluate(title=>{
   if(window.groupBook){groupBook.disposeScore();groupBook.host.parentElement.remove();}
   const Book=$tw.modules.execute('$:/plugins/huwiki/repertoire/book-widget.js')['huwiki-repertoire-book'],model=$tw.modules.execute('$:/plugins/huwiki/repertoire/model.js');
   const view=model.availableViews($tw.wiki,title).find(v=>v.abc&&(!v.sourceTitle||v.sourceTitle===title));if(!view)throw Error('Missing ABC view: '+title);
   const host=document.createElement('section');host.id='group-test';document.body.appendChild(host);
   window.groupBook=new Book({type:'huwiki-repertoire-book',attributes:{piece:{type:'string',value:title},role:{type:'string',value:view.role}}},{wiki:$tw.wiki,parentWidget:$tw.rootWidget,document});groupBook.render(host,null);host.scrollIntoView();
  },title);await page.locator('#group-test svg.abcjs-container,#group-test .abcjs-staff').first().waitFor({state:'attached'});return page.locator('#group-test');
 }
 async function geometry(selector,voices,groups,braces=0){
  await page.waitForFunction(({selector,voices,groups,braces})=>{
   const svgs=[...document.querySelectorAll(selector+' svg')].filter(svg=>svg.querySelector('.abcjs-staff')&&svg.getBoundingClientRect().width>0&&svg.getBoundingClientRect().height>0);
   return svgs.length&&svgs.every(svg=>{const systems=svg.querySelectorAll('.abcjs-staff').length/voices;return Number.isInteger(systems)&&systems>0&&svg.querySelectorAll('.abcjs-bracket').length===systems*groups&&svg.querySelectorAll('.abcjs-brace').length===systems*braces;});
  },{selector,voices,groups,braces});
 }
 async function preview(voices,groups,braces=0){
  assert.equal(await page.evaluate(()=>groupBook._score.openPrintPreview()),true);const dialog=page.locator('.huwabc-print-overlay');await dialog.waitFor();
  const save=dialog.getByRole('link',{name:'Gem PDF',exact:true});await save.waitFor({state:'visible'});await geometry('.huwabc-print-overlay',voices,groups,braces);
  assert.equal(await save.evaluate(async link=>new TextDecoder().decode((await(await fetch(link.href)).arrayBuffer()).slice(0,5))),'%PDF-');
  await dialog.getByRole('button',{name:'Luk',exact:true}).click();
 }
 async function sfOptions(book){const reveal=book.getByRole('button',{name:'Vis betjening',exact:true});if(await reveal.isVisible())await reveal.click();const panel=book.locator('.huwabc-ensemble-options');if(!await panel.evaluate(n=>n.open))await book.locator('.huwabc-ensemble-options-button').click();return panel;}
 const sf='I Left My Heart in San Francisco';let book=await mount(sf);const sfRaw=await page.evaluate(title=>$tw.wiki.getTiddler(title).fields['abc-source'],sf);
 const toolbarLabels=['Takter pr. linje','Takter pr. side','Visning','Zoom','Side'];
 async function common(book){assert.equal(await book.locator('.huwabc-score-reader').count(),1);for(const label of toolbarLabels)assert.equal(await book.getByLabel(label,{exact:true}).count(),1);assert.equal(await book.locator('.huwrep-note-settings').count(),0);}
 await common(book);let panel=await sfOptions(book),grouping=panel.locator('.huwabc-staff-groups');await grouping.locator('summary').first().click();let rows=grouping.locator('.huwabc-staff-group-row');assert.equal(await rows.count(),4);
 assert.equal(await rows.first().locator('.huwabc-group-instruments input').count(),17);assert.equal(await rows.first().locator('.huwabc-group-policy input').count(),2);
 // New group can draw from every instrument, moving selected instruments out of old groups.
 await grouping.getByRole('button',{name:'+ Tilføj gruppe',exact:true}).click();let added=rows.last();await added.getByLabel('Gruppenavn',{exact:true}).fill('A');await added.locator('.huwabc-group-instruments summary').click();
 const instruments=added.locator('.huwabc-group-instruments input');for(let i=0;i<17;i++)await instruments.nth(i).check();await added.locator('.huwabc-group-instruments summary').click();
 await added.getByLabel('Gennemgående taktstreger',{exact:true}).check();await grouping.getByRole('button',{name:'Gem gruppering',exact:true}).click();
 await geometry('#group-test .bb-notes',17,1);await preview(17,1);assert.equal(await page.evaluate(title=>$tw.wiki.getTiddler(title).fields['abc-source'],sf),sfRaw);
 book=await mount(sf);await geometry('#group-test .bb-notes',17,1);panel=await sfOptions(book);await panel.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('saxes');await panel.getByLabel('Rytmegruppe',{exact:true}).selectOption('off');await geometry('#group-test .bb-notes',5,1);await preview(5,1);
 panel=await sfOptions(book);grouping=panel.locator('.huwabc-staff-groups');if(!await grouping.evaluate(n=>n.open))await grouping.locator('summary').first().click();await grouping.getByRole('button',{name:'Brug kildens gruppering',exact:true}).click();
 book=await mount('Alone Together');await common(book);await geometry('#group-test .huwabc-page',9,3,1);const aloneRaw=await page.evaluate(()=>$tw.wiki.getTiddler('Alone Together').fields['abc-source']);
 // A nonzero SVG does not prove that the containing, clipped viewport is visible.
 // Exercise the actual book fullscreen surface, including automatic control hiding.
 for(const viewport of [{width:1180,height:850},{width:768,height:1024}]){
  await page.setViewportSize(viewport);await page.evaluate(()=>groupBook.setFullscreen(true,false));
  await page.waitForFunction(()=>groupBook.host.querySelector('.huwabc-page-viewport')?.getBoundingClientRect().height>200);
  await page.waitForFunction(()=>groupBook.host.querySelector('.huwabc-ensemble-controls')?.classList.contains('bb-controls-hidden'));
  assert.ok(await page.locator('.huwrep-book-fullscreen .huwabc-page-viewport').evaluate(n=>n.getBoundingClientRect().height)>200,'fullscreen notation stays visible after toolbar hides');
  await page.evaluate(()=>groupBook.setFullscreen(false));
  assert.ok(await book.locator('.huwabc-page-viewport').evaluate(n=>n.getBoundingClientRect().height)>100,'normal book notation stays visible');
 }
 await page.setViewportSize({width:1180,height:850});
 await page.evaluate(()=>groupBook._score._minimalPlayer.openMixer());
 const mini=page.locator('.huwabc-mini-mixer');await mini.waitFor();
 // It opens in the side panel. Detached, it can be moved and resized.
 if(!await mini.evaluate(n=>n.classList.contains('huwabc-mini-mixer--floating')))await mini.locator('.huwabc-mini-mixer-detach').click();
 await page.locator('.huwabc-mini-mixer--floating').waitFor();
 if(!await mini.locator('.huwabc-mini-mixer-tabs').isVisible())await mini.locator('.huwabc-mini-mixer-title').click();
 assert.equal(await mini.locator('.huwabc-mini-mixer-list:not(.huwabc-mini-mixer-backing)').evaluate(n=>n.firstElementChild.classList.contains('huwabc-staff-groups')),true);
 await mini.locator('.huwabc-staff-groups > summary').click();assert.equal(await mini.locator('.huwabc-staff-group-row').count(),3);
 assert.ok(await mini.locator('.huwabc-staff-group-row').first().evaluate(n=>{const a=n.getBoundingClientRect(),b=n.closest('.huwabc-mini-mixer').getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom;}),'first group is inside mixer viewport');
 await mini.evaluate(n=>n.style.height='500px');
 await mini.locator('.huwabc-mini-mixer-title').click();assert.ok(await mini.evaluate(n=>n.getBoundingClientRect().height)<130,'resized mixer collapses to its header and position');
 await mini.locator('.huwabc-mini-mixer-title').click();assert.ok(await mini.evaluate(n=>n.getBoundingClientRect().height)>=499,'expanded mixer restores resized height');
 // A short, resized mixer scrolls only its selected tab; all six tabs remain reachable.
 await mini.evaluate(n=>n.style.height='260px');
 const tabsTop=await mini.locator('.huwabc-mini-mixer-tabs').evaluate(n=>n.getBoundingClientRect().top);
 await mini.locator('.huwabc-mini-mixer-list:not(.huwabc-mini-mixer-backing)').evaluate(n=>n.scrollTop=n.scrollHeight);
 assert.ok(Math.abs(await mini.locator('.huwabc-mini-mixer-tabs').evaluate(n=>n.getBoundingClientRect().top)-tabsTop)<1,'tabs stay fixed when voices scroll');
 assert.equal(await mini.getByRole('tab').count(),6);
 assert.equal(await mini.getByRole('tab',{name:'Instrumentvisning',exact:true}).isVisible(),true);
 await mini.getByRole('tab',{name:'C7 · Akkorder',exact:true}).click();
 assert.ok(await mini.getByRole('tab').evaluateAll(nodes=>nodes.every(n=>{const a=n.getBoundingClientRect(),b=n.closest('.huwabc-mini-mixer').getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom&&a.width>0;})),'every tab remains visible in chord view');
 await mini.getByRole('tab',{name:'Stemmer',exact:true}).click();

 
 // The persistent transport survives score clicks; its explicit close still hides it.
 await book.locator('.huwrep-book-heading').click();assert.equal(await mini.isVisible(),true);
 await mini.locator('.huwabc-mini-mixer-close').click();assert.equal(await mini.isVisible(),false);
 panel=await sfOptions(book);grouping=panel.locator('.huwabc-staff-groups');await grouping.locator('summary').first().click();
 let picker=grouping.locator('.huwabc-group-instruments').first();await picker.locator('summary').click();
 await grouping.getByLabel('Gruppenavn',{exact:true}).first().click();assert.equal(await picker.evaluate(n=>n.open),false,'instrument dropdown closes on outside click');
 const scrolled=await panel.evaluate(n=>{n.scrollTop=n.scrollHeight;const p=n.closest('.huwabc-score-reader').querySelector('.huwabc-page-viewport');p.scrollTop=0;n.dispatchEvent(new WheelEvent('wheel',{deltaY:140,bubbles:true,cancelable:true}));return p.scrollTop;});
 assert.ok(scrolled>0,'scroll continues to notation beneath an open panel');
 await book.locator('.huwrep-book-heading').click();assert.equal(await panel.evaluate(n=>n.open),false,'score options close on outside click');
 // The original opener remains a working toggle as well.
 panel=await sfOptions(book);await book.locator('.huwabc-ensemble-options-button').click();assert.equal(await panel.evaluate(n=>n.open),false);



 panel=await sfOptions(book);grouping=panel.locator('.huwabc-staff-groups');await grouping.locator('summary').first().click();rows=grouping.locator('.huwabc-staff-group-row');assert.equal(await rows.count(),3);assert.equal(await rows.first().locator('.huwabc-group-instruments input').count(),8);
 await grouping.getByRole('button',{name:'+ Tilføj gruppe',exact:true}).click();added=rows.last();await added.getByLabel('Gruppenavn',{exact:true}).fill('Blæsere');await added.locator('.huwabc-group-instruments summary').click();for(let i=0;i<5;i++)await added.locator('.huwabc-group-instruments input').nth(i).check();await added.locator('.huwabc-group-instruments summary').click();await added.getByLabel('Gennemgående taktstreger',{exact:true}).check();
 await grouping.getByRole('button',{name:'Gem gruppering',exact:true}).click();await geometry('#group-test .huwabc-page',9,2,1);await preview(9,2,1);assert.equal(await page.evaluate(()=>$tw.wiki.getTiddler('Alone Together').fields['abc-source']),aloneRaw);
 book=await mount('Alone Together');await geometry('#group-test .huwabc-page',9,2,1);panel=await sfOptions(book);await panel.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('part:1');await geometry('#group-test .huwabc-page',1,0);await preview(1,0);
 panel=await sfOptions(book);await panel.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('all');await panel.getByLabel('Tonehøjde',{exact:true}).selectOption('written');await geometry('#group-test .huwabc-page',9,2,1);
 grouping=panel.locator('.huwabc-staff-groups');await grouping.locator('summary').first().click();await grouping.getByRole('button',{name:'+ Tilføj gruppe',exact:true}).click();const count=await grouping.locator('.huwabc-staff-group-row').count();await grouping.locator('.huwabc-staff-group-row').last().getByRole('button',{name:'Fjern gruppe',exact:true}).click();assert.equal(await grouping.locator('.huwabc-staff-group-row').count(),count-1);
 await grouping.getByRole('button',{name:'Brug kildens gruppering',exact:true}).click();await geometry('#group-test .huwabc-page',9,3,1);
 // Exact screen paging and shared fullscreen controls.
 panel=await sfOptions(book);await panel.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('all');await book.getByLabel('Takter pr. side',{exact:true}).selectOption('4');
 await page.waitForFunction(()=>groupBook._score._pager.info().count>=26);await book.getByRole('button',{name:'Nodepult',exact:true}).click();assert.equal(await page.locator('.huwabc-ensemble-desk').count(),1);await page.locator('.huwabc-ensemble-desk').getByRole('button',{name:'Tilbage',exact:true}).click();
 console.log('Shared reader: group dropdowns, add/remove groups, selections, written/concert, paging, fullscreen and PDF passed');
}catch(error){await mkdir('test-results/printing',{recursive:true});if(page){await page.screenshot({path:'test-results/printing/grouping-failure.png',fullPage:true}).catch(()=>{});console.error(await page.locator('#group-test').innerText().catch(()=>''));}throw error;}
finally{await browser.close();await new Promise(r=>server.close(r));}
