/** Render every classroom story at tablet and phone sizes, including choices. */
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {chromium}=await import(process.env.FORGE_STORY_BROWSER_MODULE || 'playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const dilemmas=['returneringen','vennen','ulykken','robin-hood','pillen','redningsbaaden','laegen','dommeren','vagten','doedshjaelp'];
const philosophy=['hulen','ringen','skibet','kaploebet'];
const pages=['dilemmas','filosofi'].flatMap(group=>['','en/'].flatMap(lang=>(group==='dilemmas'?dilemmas:philosophy).map(slug=>`stories/${group}/${lang}${slug}/index.html`)));
const errors=[];
let checks=0;
try{
  for(const viewport of [{width:768,height:1024},{width:1024,height:768},{width:390,height:844}]){
    const context=await browser.newContext({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1});
    try{
      const page=await context.newPage();
      page.on('pageerror',error=>errors.push(error.message));
      for(const name of pages){
        await page.goto(pathToFileURL(path.join(root,name)).href);
        await page.locator('.choice').first().waitFor();
        const layout=await page.evaluate(async()=>{
          await Promise.all([...document.images].map(img=>img.decode()));
          const art=document.querySelector('.scene-artwork');
          return {
            overflow:document.documentElement.scrollWidth>innerWidth+1,
            columns:getComputedStyle(document.querySelector('.classroom-scene')).gridTemplateColumns.split(' ').length,
            ratio:art.naturalWidth/art.naturalHeight,renderedRatio:art.clientWidth/art.clientHeight,
            animation:getComputedStyle(art).animationName,fit:getComputedStyle(art).objectFit,
            choices:document.querySelectorAll('.choice').length
          };
        });
        assert.equal(layout.overflow,false,name);
        assert.equal(layout.columns,viewport.width>700?2:1,name);
        assert.equal(layout.animation,'none',name);
        assert.equal(layout.fit,'contain',name);
        assert.ok(Math.abs(layout.ratio-layout.renderedRatio)<0.02,name+' cropped image');
        const last=page.locator('.choice').last();
        await last.scrollIntoViewIfNeeded();
        const box=await last.boundingBox();
        assert.ok(box.y>=0&&box.y+box.height<=viewport.height+1,name+' last choice clipped');
        await last.click();
        await page.locator('#back').click();
        assert.equal(await page.locator('.choice').count(),layout.choices,name+' Back');
        checks++;
      }
      if(viewport.width===1024){
        await page.goto(pathToFileURL(path.join(root,'stories/dilemmas/vagten/index.html')).href);
        await mkdir(path.join(root,'test-results/twister-artwork'),{recursive:true});
        await page.screenshot({path:path.join(root,'test-results/twister-artwork/tablet.png'),fullPage:true});
      }
    }finally{await context.close();}
  }
  assert.deepEqual(errors,[],'No reader script errors');
  const tiddlers={};
  for(const id of ['story-studio','story-english'])Object.assign(tiddlers,JSON.parse(JSON.parse(await readFile(path.join(root,'plugins',id,'dist/plugin.json'),'utf8')).text).tiddlers);
  for(const language of ['','-en']){
    for(const slug of dilemmas){
      const key='$:/plugins/huwiki/story-studio/library/examples/dilemma-'+slug+language;
      const data='data:image/webp;base64,'+(await readFile(path.join(root,'stories/dilemmas/assets',slug+'.webp'))).toString('base64');
      const story=await readFile(path.join(root,'stories/dilemmas',language?'en/':'',slug,'story.json'),'utf8');
      assert.ok(story.includes(data),key);
      assert.equal(tiddlers[key].text,story.replaceAll(data,'https://forge.xn--mns-ula.dk/stories/dilemmas/assets/'+slug+'.webp'),key);
    }
    for(const slug of philosophy){
      const key='$:/plugins/huwiki/story-studio/library/examples/filosofi-'+slug+language;
      const rows=JSON.parse(tiddlers[key].text);
      const images=rows.filter(t=>t['forge-scene-data']).map(t=>JSON.parse(t['forge-scene-data']).image).filter(Boolean);
      const names=slug==='hulen'?['hulen-start','hulen-hesten']:[slug];
      const expected=names.map(name=>'https://forge.xn--mns-ula.dk/stories/filosofi/assets/'+name+'.webp');
      assert.deepEqual(images.sort(),expected.sort(),key);
    }
  }
  console.log('Passed '+checks+' rendered story/viewport checks and all 28 library stories with linked artwork.');
}finally{await browser.close();}
