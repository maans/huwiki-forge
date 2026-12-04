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
 let panel=await sfOptions(book),grouping=panel.locator('.huwabc-staff-groups');await grouping.locator('summary').click();let inputs=grouping.locator('input[type=text]');assert.equal(await inputs.count(),17);
 for(let i=0;i<17;i++)await inputs.nth(i).fill('A');await inputs.last().blur();await grouping.getByRole('button',{name:'Gem gruppering',exact:true}).click();
 await geometry('#group-test .bb-notes',17,1);await preview(17,1);assert.equal(await page.evaluate(title=>$tw.wiki.getTiddler(title).fields['abc-source'],sf),sfRaw);
 book=await mount(sf);await geometry('#group-test .bb-notes',17,1);panel=await sfOptions(book);await panel.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('saxes');await panel.getByLabel('Rytmegruppe',{exact:true}).selectOption('off');await geometry('#group-test .bb-notes',5,1);await preview(5,1);
 panel=await sfOptions(book);grouping=panel.locator('.huwabc-staff-groups');if(!await grouping.evaluate(n=>n.open))await grouping.locator('summary').click();await grouping.getByRole('button',{name:'Brug kildens gruppering',exact:true}).click();book=await mount(sf);await geometry('#group-test .bb-notes',17,4);
 book=await mount('Alone Together');await geometry('#group-test .huwabc-page',9,3,1);const aloneRaw=await page.evaluate(()=>$tw.wiki.getTiddler('Alone Together').fields['abc-source']);
 await page.evaluate(()=>groupBook._score.openMiniMixer());const mixer=page.locator('.huwabc-mini-mixer:visible').last();await mixer.getByRole('tab',{name:'Stemmer',exact:true}).click();
 grouping=mixer.locator('.huwabc-staff-groups');await grouping.locator('summary').click();inputs=grouping.locator('input[type=text]');assert.equal(await inputs.count(),8);
 for(let i=0;i<5;i++)await inputs.nth(i).fill('1');await inputs.nth(4).blur();await grouping.getByRole('button',{name:'Gem gruppering',exact:true}).click();
 await geometry('#group-test .huwabc-page',9,2,1);await preview(9,2,1);assert.equal(await page.evaluate(()=>$tw.wiki.getTiddler('Alone Together').fields['abc-source']),aloneRaw);
 book=await mount('Alone Together');await geometry('#group-test .huwabc-page',9,2,1);
 await page.evaluate(()=>groupBook._score.openMiniMixer());grouping=page.locator('.huwabc-mini-mixer:visible').last().locator('.huwabc-staff-groups');await grouping.locator('summary').click();await grouping.getByRole('button',{name:'Brug kildens gruppering',exact:true}).click();await geometry('#group-test .huwabc-page',9,3,1);
 console.log('Staff grouping: editable letters/numbers, piano/overlays, saved views, subsets, PDF and reset passed');
}catch(error){await mkdir('test-results/printing',{recursive:true});if(page){await page.screenshot({path:'test-results/printing/grouping-failure.png',fullPage:true}).catch(()=>{});console.error(await page.locator('#group-test').innerText().catch(()=>''));}throw error;}
finally{await browser.close();await new Promise(r=>server.close(r));}
