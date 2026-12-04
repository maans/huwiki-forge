import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {chromium} from 'playwright-core';
const file=process.argv[2]||'.print-fixture/wiki/bjarke/index.html';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:1024,height:768},hasTouch:true});
 await context.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 const page=await context.newPage();page.setDefaultTimeout(30000);
 await page.goto(pathToFileURL(path.resolve(file)).href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.$tw&&$tw.rootWidget);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const title='I Left My Heart in San Francisco';
 async function mount(piece,role){
  await page.evaluate(({piece,role})=>{
   if(window.printBook){printBook.disposeScore();printBook.host.remove();}
   const Book=$tw.modules.execute('$:/plugins/huwiki/repertoire/book-widget.js')['huwiki-repertoire-book'];
   const attrs={piece:{type:'string',value:piece},role:{type:'string',value:role}};
   const root=document.createElement('div');root.id='print-test';document.body.appendChild(root);
   window.printBook=new Book({type:'huwiki-repertoire-book',attributes:attrs},{wiki:$tw.wiki,parentWidget:$tw.rootWidget,document});
   printBook.render(root,null);root.scrollIntoView();
  },{piece,role});
  return page.locator('#print-test .huwrep-book');
 }
 async function openOptions(book){
  const settings=book.locator('.huwrep-session-settings');
  if(await settings.getAttribute('open')!==null)await settings.locator(':scope>summary').click();
  const reveal=book.getByRole('button',{name:'Vis betjening',exact:true});
  if(await reveal.isVisible())await reveal.click();
  await book.locator('.huwabc-ensemble-options-button').click();
 }
 async function preview(book,expectedVoices,download=false,expectedMode){
  await book.locator('.huwrep-session-settings>summary').click();
  const menu=book.locator('.huwrep-book-print-menu');assert.equal(await menu.isVisible(),true);
  await menu.locator('summary').click();await menu.getByRole('button',{name:'Udskriv de viste noder',exact:true}).click();
  const dialog=page.locator('.huwabc-print-overlay');await dialog.waitFor();
  assert.ok(await dialog.locator('.huwabc-page svg').count()>0,'Preview has rendered music');
  if(expectedMode){assert.match(await dialog.locator('.huwabc-print-header').textContent(),new RegExp(expectedMode));assert.match(await dialog.textContent(),/takt 1–68/);}
  const voices=await dialog.locator('svg').evaluateAll(svgs=>{
   const found=new Set();for(const svg of svgs)for(const e of svg.querySelectorAll('[class]'))for(const c of e.classList)if(/^abcjs-v\d+$/.test(c))found.add(c);return found.size;
  });
  assert.equal(voices,expectedVoices,'Printed voices match the reader selection');
  if(download){
   const link=dialog.getByRole('link',{name:/Gem PDF|Save PDF/});await link.waitFor({state:'visible'});
   const bytes=await link.evaluate(async a=>{const b=new Uint8Array(await(await fetch(a.href)).arrayBuffer());return {header:new TextDecoder().decode(b.slice(0,5)),size:b.length};});
   assert.equal(bytes.header,'%PDF-');assert.ok(bytes.size>1000);console.log('PDF bytes',bytes.size);
  }
  await dialog.getByRole('button',{name:/Tilbage|Back/}).click();await dialog.waitFor({state:'detached'});
 }
 let book=await mount(title,'abc');await book.locator('.bb-notes svg').first().waitFor();
 assert.equal(await book.locator('.huwrep-book-print-menu').getAttribute('hidden'),null);
 await preview(book,17,true,'C-partitur');console.log('Full 17-part C score printed');
 await openOptions(book);
 await book.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('saxes');
 await book.getByLabel('Rytmegruppe',{exact:true}).selectOption('off');
 await book.getByLabel('Tonehøjde',{exact:true}).selectOption('written');
 await book.locator('.huwabc-ensemble-options-button').click();
 await preview(book,5,true,'Skrevne stemmer');console.log('Five written saxophone parts printed');
 await openOptions(book);
 await book.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('TS1');
 await book.getByLabel('Tonehøjde',{exact:true}).selectOption('concert');
 await book.locator('.huwabc-ensemble-options-button').click();
 await preview(book,1,true,'C-partitur');console.log('Single tenor part printed');
 await page.evaluate(()=>{
  $tw.wiki.addTiddler({title:'Print test ordinary ABC','repertoire-kind':'piece','abc-source':'X:1\nT:Print test\nM:4/4\nL:1/4\nK:C\nC D E F|G A B c|]',text:''});
 });
 book=await mount('Print test ordinary ABC','abc');await book.locator('.huwabc-page svg').first().waitFor();
 await preview(book,1,true);console.log('Ordinary ABC book printed');
 // The compact standalone reader has no Advanced print button either.
 await page.evaluate(()=>{
  const host=document.createElement('div');document.body.appendChild(host);
  const Score=$tw.modules.execute('$:/plugins/huwiki/abc/score-widget.js')['huwiki-abc'];
  window.compactPrint=new Score({type:'huwiki-abc',attributes:{tiddler:{type:'string',value:'Print test ordinary ABC'},view:{type:'string',value:'auto'}}},{wiki:$tw.wiki,parentWidget:$tw.rootWidget,document});compactPrint.setVariable('currentTiddler','Print test ordinary ABC');compactPrint.setVariable('storyTiddler','Print test ordinary ABC');compactPrint.render(host,null);
 });
 await page.waitForFunction(()=>window.compactPrint?._minimalPlayer?.pager,null,{timeout:5000}).catch(async error=>{console.log('Standalone fixture state',await page.evaluate(()=>({standalone:compactPrint._standaloneView,view:compactPrint._scoreView,player:!!compactPrint._minimalPlayer,text:compactPrint.host?.textContent})));throw error;});
 assert.equal(await page.evaluate(()=>compactPrint.openPrintPreview()),true);await page.locator('.huwabc-print-overlay').waitFor();
 await page.locator('.huwabc-print-overlay').getByRole('button',{name:/Tilbage|Back/}).click();
 assert.deepEqual(errors,[]);console.log('Compact ABC reader printed; no runtime errors');
 await context.close();
}finally{await browser.close();}
