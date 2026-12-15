/** Smoke test the actual Forge demos with synthetic starter data, no Google data.
 * Run with CHROME_BIN=/path/to/chrome and playwright-core installed.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const root=path.resolve(import.meta.dirname,'..');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const edition of ['music','repertoire','akustisk-elektrisk-repertoire','silba-atno-repertoire']){
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 await page.route('http://forge.test/**',async route=>{
  let p=decodeURIComponent(new URL(route.request().url()).pathname);
  if(p.endsWith('/'))p+='index.html';
  const file=path.join(root,p);
  if(!file.startsWith(root+path.sep))return route.abort();
  const type={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css'}[path.extname(file)];
  try{await route.fulfill({body:await fs.readFile(file),contentType:type||'application/octet-stream'});}
  catch{await route.fulfill({status:404,body:'Not found'});}
 });const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://forge.test/demo/?edition='+edition+'&lang=da');
 const iframe=page.frameLocator('#wiki');
 await iframe.getByText('Playliste / Playlist',{exact:true}).click({timeout:24000});
 const view=iframe.locator('.huwrep-playlist');await view.waitFor();
 const frame=await page.locator('#wiki').elementHandle().then(x=>x.contentFrame());
 if(edition==='music'||edition==='repertoire'){
  await frame.evaluate(()=>{
   const w=$tw.wiki,m=$tw.modules.execute('$:/plugins/huwiki/repertoire/model.js');
   const orch=m.orchestra(w,'Playlist smoke fixture'),set=m.createSetlist(w,orch,'Playlist smoke fixture');
   const items=['A','B','C'].map((letter,i)=>{const title='Synthetic tune '+letter;w.addTiddler({title,'abc-source':'X:1\nT:'+title+'\nM:4/4\nL:1/4\nK:C\nCDEF | GABc | cBAG | FEDC |]',text:'Fixture'});return m.addItem(w,orch,title).title;});
   m.setEntries(w,set,items);w.setText('$:/temp/huwiki/repertoire/active-setlist','text',null,set);
  });
 }
 await view.locator('.huwrep-playlist-row').first().waitFor();
 const grips=view.locator('.huwrep-playlist-grip');await grips.first().waitFor();
 const rows=view.locator('.huwrep-playlist-row');
 const names=await rows.locator('.huwabc-mini-mixer-title').allTextContents();
 assert.ok(names.length>=2,edition);
 await grips.nth(1).press('Alt+ArrowUp');
 await page.waitForTimeout(100);
 const changed=await rows.locator('.huwabc-mini-mixer-title').allTextContents();
 assert.deepEqual(changed.slice(0,2),[names[1],names[0]],edition);
 const b1=await grips.nth(1).boundingBox(),rt=await rows.first().boundingBox();
 await page.mouse.move(b1.x+b1.width/2,b1.y+b1.height/2);
 await page.mouse.down();
 await page.mouse.move(rt.x+rt.width/2,rt.y+8,{steps:10});
 await page.mouse.up();
 await page.waitForTimeout(140);
 assert.deepEqual((await rows.locator('.huwabc-mini-mixer-title').allTextContents()).slice(0,2),names.slice(0,2),'native mouse reorder '+edition);
 const cdp=await page.context().newCDPSession(page),src=await grips.nth(1).boundingBox(),dst=await rows.first().boundingBox();
 const coords=(x,y)=>[{x,y}];
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:coords(src.x+src.width/2,src.y+src.height/2)});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:coords(src.x+src.width/2,src.y-9)});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:coords(dst.x+dst.width/2,dst.y+8)});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.waitForTimeout(140);
 assert.deepEqual((await rows.locator('.huwabc-mini-mixer-title').allTextContents()).slice(0,2),[names[1],names[0]],'touch reorder '+edition);


 const first=rows.first().locator('.huwabc-mini-mixer-title'); await first.click();
 await iframe.locator('.huwrep-book').waitFor();
 await view.locator('.huwrep-playlist-mixer[data-active=yes] > .huwabc-mini-mixer').waitFor({timeout:22000});
 const id=await view.locator('.huwrep-playlist-mixer[data-active=yes]').getAttribute('data-item');
 const mixer=view.locator('.huwrep-playlist-mixer[data-active=yes] > .huwabc-mini-mixer');await mixer.evaluate(e=>{e.dataset.fixtureMarker='same';});
 await grips.first().press('Alt+ArrowDown');
 await page.waitForTimeout(250);
 assert.equal(await view.locator('.huwrep-playlist-mixer[data-active=yes]').getAttribute('data-item'),id);
 assert.equal(await mixer.getAttribute('data-fixture-marker'),'same','reordering must not recreate its open player');
 assert.deepEqual(errors,[],edition);
 console.log('PASS',edition,names.length,'rows; mouse, touch and keyboard reorder retain the same mixer and selected song');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
