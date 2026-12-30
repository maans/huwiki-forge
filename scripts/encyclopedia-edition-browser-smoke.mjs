// Opens the Encyclopedia Edition as a Danish and an English visitor.
// CHROME=/path/to/chrome node scripts/encyclopedia-edition-browser-smoke.mjs [folder for pictures]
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
const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 for(const [lang,width] of [['en',1280],['da',1280],['en',390]]){
  const da=lang==='da',page=await browser.newPage({viewport:{width,height:1000}}),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  await page.route(u=>u.hostname!=='127.0.0.1'&&/^https?:/.test(u.protocol),r=>r.abort());
  await page.goto(`http://127.0.0.1:${server.address().port}/demo/?edition=encyclopedia&lang=${lang}`);
  const wiki=page.frameLocator('#wiki'),picture=async name=>{if(pictures)await page.screenshot({path:join(pictures,`encyclopedia-${lang}-${width}-${name}.png`)});};
  await wiki.locator('[data-tiddler-title="Velkommen"]').waitFor({timeout:60000});
  const frame=page.frames().find(f=>f.url().startsWith('blob:')),shown=()=>frame.evaluate(()=>document.body.innerText),danish=/[æøåÆØÅ]|\b(og|ikke|eller|Find vej|Søg)\b/;
  const read=async(title,has)=>{await frame.evaluate(t=>{$tw.wiki.addTiddler({title:'$:/StoryList',list:$tw.utils.stringifyList([t])});$tw.wiki.addTiddler({title:'$:/HistoryList','current-tiddler':t});},title);await wiki.locator(`[data-tiddler-title="${title}"]`).waitFor();await page.waitForTimeout(500);const text=await shown();for(const x of has)assert.ok(text.includes(x),title+' '+x+'\n'+text);if(!da)assert.doesNotMatch(text.replace(/Télumire|''Stjernehimlen''|Stjernehimlen, which/g,''),danish,title);assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),title+' fits');return text;};
  await read('Velkommen',[da?'Kom godt i gang':'Get started']);assert.equal(await wiki.locator('.enc-menu a[href="#HUWiki%20Community"]').first().textContent(),da?'TiddlyWiki-fællesskabet':'TiddlyWiki Community');await picture('start');
  await read('Stjernehimlen',da?['Find vej','Find Karlsvognen','Find de syv stjerner']:['Find your way','Find the Big Dipper','Find the seven stars']);await picture('topic');
  await read('Find Nordstjernen',da?['Stjernehimlen','Find vej','Find Karlsvognen']:['The night sky','Find your way','Find the Big Dipper']);
  await read('Din første artikel',[da?'Et nyt emne':'A new topic']);await read('Menu og redigering',[]);
  await read('Bokse, ord og indhold',[da?'Godt at vide':'Good to know']);await wiki.locator('.enc-gloss-button').click();await wiki.locator('.enc-gloss-popup').getByText(da?'En gruppe stjerner':'A group of stars').waitFor();await picture('blocks');
  // Every link leads to something.
  const missing=await frame.evaluate(()=>$tw.wiki.filterTiddlers('[all[tiddlers]!is[system]links[]unique[]]').filter(t=>!/^https?:/.test(t)&&!$tw.wiki.tiddlerExists(t)&&!$tw.wiki.isShadowTiddler(t)));assert.deepEqual(missing,[]);
  // Search finds an article by a word in the visitor's own language.
  if(width<700)await wiki.locator('button').filter({hasText:'☰'}).first().click();
  await wiki.locator('.enc-search input').fill(da?'nattehimlen':'night sky');await wiki.locator('.enc-search-title').getByText(da?'Find Karlsvognen':'Find the Big Dipper').waitFor();
  if(da){await wiki.locator('.enc-search input').fill('stjerner');await wiki.locator('.enc-search').getByText('4 resultater for »stjerner«').waitFor();}
  assert.match(await wiki.locator('.enc-search').innerText(),da?/Find de syv/:/Find the seven/);await picture('search');
  assert.deepEqual(errors,[]);console.log('PASS Encyclopedia Edition',lang,width+'px');await page.close();
 }
}finally{await browser.close();server.close();}
