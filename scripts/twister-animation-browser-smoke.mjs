import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
const {chromium}=await import(process.env.FORGE_STORY_BROWSER_MODULE || 'playwright-core');
const server=createServer(async (req,res)=>{
  try {
    const pathname=new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html');
    const file=path.resolve(root,'.'+decodeURIComponent(pathname));
    if(!file.startsWith(root+path.sep)) throw Error('Outside the fixture root');
    let content=await readFile(file);
    // AniMus is an optional addition to Twister. Add it, and the lighthouse
    // story that ends with an animation, to keep testing the full integration.
    if(pathname==='/editions/twister/manifest.json'){
      const manifest=JSON.parse(content);
      manifest.plugins.push('../../plugins/abc/dist/plugin.json','../../plugins/musical/dist/plugin.json');
      manifest.tiddlers=manifest.tiddlers.map(item=>item==='tiddlers/seed.json'?'../../fixtures/twister-animation/seed.json':item);
      content=JSON.stringify(manifest);
    }
    const types={'.html':'text/html','.mjs':'text/javascript','.json':'application/json','.css':'text/css'};
    res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');
    res.end(content);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome',headless:true});
  for(const [language,labels] of [
    ['da',['Fortsæt historien','Undersøg skuret','Tag nøglen og gå til tårnet','Lås op med messingnøglen','Træk i håndtaget']],
    ['en',['Continue story','Explore the shed','Take the key and go to the tower','Unlock the door with the brass key','Pull the lever']]
  ]){
    const viewport=language==='da'?{width:1376,height:828}:{width:1024,height:700};
    const context=await browser.newContext({viewport,hasTouch:true});
    try {
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      page.on('pageerror',error=>console.error('Reader error:',error.message));
      await page.goto('http://127.0.0.1:'+server.address().port+'/demo/?edition=twister&lang='+language);
      const wiki=page.frameLocator('#wiki');
      await wiki.getByRole('button',{name:labels[0],exact:true}).click();
      const storyTitle=language==='da'?'Nøglen til fyrtårnet':'The key to the lighthouse';
      await wiki.locator('.fs-story-select select, select.fs-story-select').selectOption({label:storyTitle});
      await wiki.getByRole('button',{name:language==='da'?'Prøv':'Try',exact:true}).click();
      const previewSelector=language==='da'?'.fs-player-frame':'.fs-reader-preview-frame';
      if(language==='en') await wiki.getByRole('button',{name:'View reader edition',exact:true}).click();
      const reader=wiki.frameLocator(previewSelector);
      try {
        for(const label of labels.slice(1)) await reader.locator('button.choice').filter({hasText:label}).click();
      } catch(error) {
        const studioText=await wiki.locator('.forge-story-studio').innerText();
        const readerText=await reader.locator('body').allTextContents();
        console.error(studioText.slice(-2500),readerText.map(value=>value.slice(0,600)));
        throw error;
      }
      const animation=reader.frameLocator('.scene-media');
      const player=animation.locator('.huw-site-animus[data-animus-ready]');
      await animation.locator('.huw-site-animus[data-playing="true"]').waitFor();
      assert.equal(await reader.locator('.ending').evaluate(ending=>{
        const bounds=ending.getBoundingClientRect();
        return bounds.top>=document.querySelector('.reader-toolbar').getBoundingClientRect().bottom&&bounds.bottom<=innerHeight;
      }),true,language+' ending fits inside the reader without scrolling');
      const fits=()=>player.evaluate(host=>{
        const controls=host.querySelector('.huw-animus-controls').getBoundingClientRect();
        const stage=host.querySelector('.huw-animus-stage').getBoundingClientRect();
        const status=host.querySelector('.huw-animus-status').getBoundingClientRect();
        return controls.top>=stage.bottom-1&&status.top>=controls.bottom-1&&status.bottom<=innerHeight+1&&stage.height>0;
      });
      assert.equal(await fits(),true,language+' inline controls');
      const range=animation.locator('.huw-animus-range');
      await range.evaluate(slider=>{
        slider.value=slider.max;
        slider.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await animation.locator('.huw-site-animus[data-playing="false"]').waitFor();
      await animation.locator('.huw-animus-play').tap();
      await animation.locator('.huw-site-animus[data-playing="true"]').waitFor();
      assert.ok(await player.evaluate(host=>Number(host.dataset.time)<2),language+' replay starts at the beginning');
      const full=animation.locator('.huw-animus-fullscreen');
      await full.tap();
      await page.locator('#wiki.forge-animation-expanded').waitFor();
      await wiki.locator(previewSelector+'.fs-animation-expanded').waitFor();
      await reader.locator('.scene-media-expanded').waitFor();
      const box=await player.boundingBox();
      assert.equal(Math.round(box.width),viewport.width);
      assert.equal(Math.round(box.height),viewport.height);
      assert.ok(Math.abs(box.x)<1&&Math.abs(box.y)<1);
      assert.equal(await fits(),true,language+' expanded controls');
      await full.tap();
      await page.locator('#wiki.forge-animation-expanded').waitFor({state:'detached'});
      await reader.locator('.scene-media-expanded').waitFor({state:'detached'});
      assert.equal(await fits(),true,language+' inline controls after exit');
    } finally {await context.close();}
  }
  console.log('Twister lighthouse: autoplay, tap to replay, complete scene and page-wide fullscreen pass in both languages.');
} finally {
  if(browser) await browser.close();
  server.close();
}
