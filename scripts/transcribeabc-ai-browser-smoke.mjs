// TranscribeABC AI in an installed Chrome, with a simulated model. No real AI is asked.
// CHROME=/path/to/chrome node scripts/transcribeabc-ai-browser-smoke.mjs [folder for pictures]
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {assembleHtml} from '../assembler/assemble.mjs';
import {loadChoices,composeWiki} from '../assembler/compose.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=fileURLToPath(new URL('../',import.meta.url)),pictures=process.argv[2];
let wiki='',approved=true,more=false;const asked=[];
const answer=['[["\\"G\\"B4 d4","[DG]8","G,4 D,4"],["\\"Am\\"c4 \\"D\\"A4","[EA]4 [DF]4","A,,4 D,4"],["\\"G\\"B2 c2 d2 B2","[DG]8","G,4 B,,4"],["\\"D\\"A8","[DF]8","D,4 D,4"],["\\"C\\"e4 \\"G\\"d4","[EG]4 [DG]4","C,4 G,,4"],["\\"C\\"c4 \\"G\\"B4","[EG]4 [DG]4","C,4 G,4"],["\\"D\\"A2 B2 c2 A2","[DF]8","D,4 D,4"],["\\"G\\"G8","[B,D]8","G,,8"]]'].map(x=>JSON.parse(x))[0];
// Bar 2 is too short the first time, and bar 7 every time.
function model(messages){
 asked.push(messages);const last=messages.at(-1).content,again=/right length/.test(last);
 const bars=again?[...last.matchAll(/^bar (\d+), voice/gm)].map(m=>+m[1]):(([a,b])=>Array.from({length:b-a+1},(x,i)=>a+i))(/Write bars (\d+) to (\d+)/.exec(last).slice(1).map(Number));
 return '```json\n'+JSON.stringify({bars:bars.map(bar=>({bar,voices:answer[bar-1].map((v,i)=>i===0&&(bar===7||bar===2&&!again)?'c2':v)}))})+'\n```';
}
const server=createServer(async(req,res)=>{
 const path=decodeURIComponent(new URL(req.url,'http://x').pathname);let body='';for await(const c of req)body+=c;
 const send=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
 if(path==='/wiki.html'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(wiki);}
 if(path==='/_forgeshare/bridge/pair')return send({code:'AB12CD34'});
 if(path.startsWith('/_forgeshare/')&&!approved){res.statusCode=403;return send({error:'x'});}
 if(path==='/_forgeshare/bridge/connections')return send({connections:[{id:'c1',name:'Min Gemini',provider:'gemini',model:'test-model',hasKey:true},...(more?[{id:'c2',name:'OpenAI',provider:'openai',model:'other',hasKey:true}]:[])]});
 if(path==='/_forgeshare/bridge/generate'){const x=JSON.parse(body);assert.equal(x.consent,true);return send({ok:true,content:model(x.messages)});}
 try{const file=await readFile(join(root,normalize(path)));res.setHeader('Content-Type',{'.json':'application/json','.html':'text/html'}[extname(path)]||'application/octet-stream');res.end(file);}catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome'});
try{
 const choices=await loadChoices(base+'/assembler/'),core=await readFile(join(root,'core/empty.html'),'utf8');
 for(const [lang,width,way] of [['da',1280,'vault'],['en',390,'manual'],['da',1280,'none']]){
  const da=lang==='da';asked.length=0;
  wiki=assembleHtml(core,(await composeWiki({choices,editionId:'transcribeabc-ai',language:da?'da-DK':'en-GB'})).tiddlers);
  const page=await browser.newPage({viewport:{width,height:1100}}),errors=[],outside=[],asks=[];page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{asks.push(d.message());d.accept();});
  await page.route(u=>!u.href.startsWith(base)&&/^https?:/.test(u.protocol),async r=>{
   const u=r.request().url();if(u==='http://127.0.0.1:1234/v1/chat/completions')return r.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},json:{choices:[{message:{content:model(JSON.parse(r.request().postData()).messages)}}]}});
   outside.push(u);return r.abort();});
  await page.addInitScript(way=>localStorage.setItem('huwiki-ai-settings-v0.1',JSON.stringify(way==='manual'?{connectionMode:'manual',provider:'lmstudio',lmstudioModel:'local-test'}:{})),way);
  await page.goto(base+'/wiki.html');
  const card=t=>page.locator(`[data-tiddler-title="${t}"]`),shot=async name=>{if(pictures)await page.screenshot({path:join(pictures,`voices-${lang}-${way}-${name}.png`),fullPage:true});};
  await card('Two Lamps').locator('.forge-score-bar').first().waitFor();
  assert.equal(await card('Two Lamps · answer').count(),0);await shot('start');
  await card('Two Lamps').getByRole('button',{name:da?/Flere stemmer/:/More voices/}).click();
  const panel=card('Two Lamps').locator('.forge-voices-panel');
  if(way==='none')await panel.locator('select').nth(2).selectOption('wiki');else await panel.getByText(way==='vault'?/Min Gemini · test-model/:/LM Studio · local-test/).waitFor();
  await shot('panel');await panel.getByRole('button',{name:da?'Skriv stemmerne':'Write the voices'}).click();
  const title='Two Lamps · 3 '+(da?'stemmer':'voices');await card(title).locator('.forge-score-bar').first().waitFor({timeout:60000}).catch(async e=>{throw Error('no card: '+await panel.innerText()+' '+errors);});
  await page.waitForTimeout(700);await shot('result');
  const fields=await page.evaluate(t=>({...$tw.wiki.getTiddler(t).fields}),title);
  const count=await page.evaluate(abc=>$tw.modules.execute('$:/plugins/huwiki/abc/vendor/abcjs.js').parseOnly(abc)[0].warnings||[],fields['abc-source']);assert.deepEqual(count,[]);
  if(way==='none'){assert.equal(asked.length,0);assert.equal(asks.length,0);}
  else{
   assert.equal(asks.length,1,'asked before anything is sent');assert.equal(asked.length,4,'two questions, two corrections');
   assert.ok(!JSON.stringify(asked).includes('SUQz')&&JSON.stringify(asked).length<60000,'no sound is sent');
   assert.match(fields['abc-source'],/\[V:1\] "G"B4 d4 \| "Am"c4 "D"A4/);assert.match(fields.text,da?/passede ikke i takt 7/:/did not fit in bar 7/);assert.match(fields.text,/Two Lamps/);
   const heard=/(\d+) (?:af|of) (\d+) (?:toner|notes)/.exec(fields.text);assert.ok(heard[1]/heard[2]>.9,fields.text);
  }
  assert.equal(JSON.parse(fields['repertoire-audio-sync']).length,8);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'not wider than the screen');
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  console.log('PASS',lang,width,way,'·',fields.text.replace(/\n+/g,' '));await page.close();
 }
 {
  // Opened through ForgeShare, but not approved: no key field, and it goes on by itself.
  approved=false;const page=await browser.newPage({viewport:{width:1280,height:1100}}),seen=[];page.on('dialog',d=>{seen.push(d.message());d.accept('Mac');});page.setDefaultTimeout(20000);
  wiki=assembleHtml(core,(await composeWiki({choices,editionId:'transcribeabc-ai',language:'da-DK'})).tiddlers);await page.goto(base+'/wiki.html');
  await page.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[HUWiki AI · Forbindelser]] [[Two Lamps]]'}));
  const status=page.locator('.huw-ai-connection-status').first();await status.getByText(/åbnet gennem ForgeShare/).waitFor();assert.equal(await status.locator('input[type=password]').isVisible(),false,'no key is asked for');
  const lamps=page.locator('[data-tiddler-title="Two Lamps"]');await lamps.getByRole('button',{name:/Flere stemmer/}).click();const link=lamps.getByRole('button',{name:'Forbind til ForgeShare'});await link.waitFor();
  assert.equal(await lamps.getByRole('button',{name:'Skriv stemmerne'}).isDisabled(),true);await link.click();await lamps.getByText(/Venter på dig/).waitFor();assert.match(seen.at(-1),/AB12CD34/);
  if(pictures)await page.screenshot({path:join(pictures,'voices-pairing.png'),fullPage:true});
  await status.getByRole('button',{name:'Forbind til ForgeShare'}).click();await status.getByText(/Venter på dig/).waitFor();approved=true;
  await lamps.getByText(/Min Gemini · test-model/).waitFor();assert.equal(await lamps.getByRole('button',{name:'Skriv stemmerne'}).isEnabled(),true);await status.getByText(/Valgt model: test-model/).waitFor();
  // The list tells which AI is ready through ForgeShare, and every other can still be used.
  const list=status.locator('select').first(),shot=async n=>{if(pictures)await status.screenshot({path:join(pictures,'choice-'+n+'.png')});};
  assert.deepEqual(await list.locator('optgroup').first().locator('option').allTextContents(),['✓ Google Gemini · Min Gemini']);assert.equal(await list.locator('optgroup').nth(1).locator('option').count(),5);
  await status.getByText('✓ Understøttet af ForgeShare.').waitFor();assert.equal(await status.locator('input[type=password]').count(),0);await shot('forgeshare');
  await list.selectOption('own:claude');await status.getByText(/kan ikke gemme en nøgle til Claude/).waitFor();assert.equal(await status.locator('input[type=password]').isVisible(),true);await shot('own-key');
  await list.selectOption('own:openai');await status.getByText(/ikke fået adgang til OpenAI/).waitFor();assert.equal(await status.locator('input[type=password]').isVisible(),false);await shot('give-access');
  approved=false;await status.getByRole('button',{name:'Giv adgang i ForgeShare'}).click();await status.getByText(/Venter på dig/).waitFor();more=true;approved=true;await status.getByText('✓ Understøttet af ForgeShare.').waitFor();assert.match(await list.locator('option:checked').textContent(),/✓ OpenAI/);
  await list.selectOption('own:gemini');await status.getByText('✓ ForgeShare har allerede en forbindelse til Google Gemini.').waitFor();await status.getByRole('button',{name:'Brug ForgeShare'}).click();await status.getByText('✓ Understøttet af ForgeShare.').waitFor();
  console.log('PASS ForgeShare: asks for approval, waits, and uses the connection without a key');await page.close();
 }
 {
  // An ordinary file, without ForgeShare: the same list, with one's own key.
  const page=await browser.newPage(),file=join(await mkdtemp(join(tmpdir(),'voices-')),'wiki.html');await writeFile(file,wiki);page.setDefaultTimeout(20000);await page.goto('file://'+file);
  await page.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[HUWiki AI · Forbindelser]]'}));const status=page.locator('.huw-ai-connection-status').first();
  await status.getByText(/Åbn wikien gennem ForgeShare/).waitFor();assert.equal(await status.locator('optgroup').count(),1);assert.equal(await status.locator('input[type=password]').isVisible(),true);
  if(pictures)await status.screenshot({path:join(pictures,'choice-file.png')});console.log('PASS without ForgeShare: own key');await page.close();
 }
}finally{await browser.close();server.close();}
