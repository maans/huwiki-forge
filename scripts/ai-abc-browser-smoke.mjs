// ✨ on a tune: help with the ABC notation, in an installed Chrome with a simulated model. No real AI is asked.
// CHROME=/path/to/chrome node scripts/ai-abc-browser-smoke.mjs [folder for pictures]
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {assembleHtml} from '../assembler/assemble.mjs';
import {loadChoices,composeWiki} from '../assembler/compose.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=fileURLToPath(new URL('../',import.meta.url)),pictures=process.argv[2];let wiki='',reply=()=>'',asked=[];
const server=createServer(async(req,res)=>{
 const path=decodeURIComponent(new URL(req.url,'http://x').pathname);let body='';for await(const c of req)body+=c;const send=d=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(d));};
 if(path==='/wiki.html'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(wiki);}
 if(path==='/_forgeshare/bridge/connections')return send({perMinute:30,connections:[{id:'c1',name:'Google Gemini',provider:'gemini',model:'test-model',hasKey:true}]});
 if(path==='/_forgeshare/bridge/generate'){const x=JSON.parse(body);asked.push(x);return send({ok:true,content:await reply(x.messages)});}
 try{res.end(await readFile(join(root,normalize(path))));}catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome'});
const wrong='X:1\nT:Vals\nM:3/4\nL:1/8\nK:G\nG2B2d2|G2B2d3|A2c2e2|G6|]\n',right=wrong.replace('d3','d2'),chords=right.replace('G2B2d2|','"G"G2B2d2|').replace('A2c2e2','"Am"A2c2e2');
try{
 const choices=await loadChoices(base+'/assembler/'),core=await readFile(join(root,'core/empty.html'),'utf8');
 for(const [lang,width] of [['da',1180],['en',390]]){
  const da=lang==='da',t=(d,e)=>da?d:e;asked=[];
  wiki=assembleHtml(core,[...(await composeWiki({choices,editionId:'transcribeabc-ai',language:da?'da-DK':'en-GB'})).tiddlers.filter(x=>x.title!=='$:/DefaultTiddlers'),
   {title:'Vals','abc-source':wrong,text:'','abc-minimal':'yes',tags:'Danse'},{title:'Hemmelig','abc-source':right,text:'','ai-exclude':'yes'},{title:'$:/DefaultTiddlers',text:'Vals Hemmelig'}]);
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/wiki.html');const card=page.locator('[data-tiddler-title="Vals"]').first(),press=n=>card.getByRole('button',{name:n,exact:true}).click(),field=(n,f='abc-source')=>page.evaluate(([n,f])=>$tw.wiki.getTiddler(n)?.fields[f],[n,f]),shot=async n=>{if(pictures)await page.screenshot({path:join(pictures,`abc-${lang}-${n}.png`)});};
  await card.locator('.huwabc-score svg:visible').first().waitFor();
  await card.getByRole('button',{name:t('Arbejd med denne tiddler med AI','Work on this tiddler with AI')}).click();await card.getByText(/✓ Google Gemini · test-model/).first().waitFor();
  // The panel is above the score, where it can be seen.
  const [panel,score]=await page.evaluate(()=>['.huw-ai-work','.huwabc-score'].map(s=>document.querySelector('[data-tiddler-title="Vals"] '+s).getBoundingClientRect().top));assert.ok(panel<score&&panel<900,`panel ${panel}, score ${score}`);await shot('1-open');
  // The wiki counts by itself.
  await card.getByText(t('takt 2 varer 3,5/4 i stedet for 3/4','bar 2 lasts 3.5/4 instead of 3/4')).waitFor();
  // A wrong proposal is sent back once, with what was counted.
  reply=m=>m.length>2?'CHANGE\n```abc\n'+right+'```':'CHANGE\n'+wrong.replace('A2c2e2','A2c2e4');
  await press(t('Find og ret fejl','Find and correct mistakes'));await card.locator('.huw-ai-work-notes svg').waitFor();assert.equal(asked.length,2);assert.match(asked[0].messages.at(-1).content,/bar 2 lasts 3.5\/4/);assert.match(asked[1].messages.at(-1).content,/bar 3 lasts 4\/4/);
  assert.equal(await field('Vals'),wrong);await shot('2-proposal');
  await press(t('Erstat noderne','Replace the notes'));await card.getByText(t('✓ Noderne er ændret.','✓ The notes are changed.')).waitFor();assert.equal(await field('Vals'),right);await card.getByText(t(/Alle takter har den rigtige længde/,/Every bar has the right length/)).waitFor();
  await press(t('Fortryd','Undo'));assert.equal(await field('Vals'),wrong);
  // Changed notes are pointed out when only chords were asked for.
  await page.evaluate(x=>$tw.wiki.setText('Vals','abc-source',null,x),right);await card.getByText(t(/Alle takter har den rigtige længde/,/Every bar has the right length/)).waitFor();await page.waitForTimeout(600);
  reply=()=>'CHANGE\n'+chords.replace('G6','A6');await press(t('Skriv becifring','Write chord symbols'));await card.getByText(t(/har også ændret toner/,/has changed notes too/)).waitFor();await press(t('Kassér','Discard'));
  reply=()=>'CHANGE\n'+chords;await press(t('Skriv becifring','Write chord symbols'));await card.locator('.huw-ai-work-notes svg').waitFor();assert.equal(await card.getByText(t(/har også ændret toner/,/has changed notes too/)).count(),0);await shot('3-chords');
  // Kept as one more view of the tune.
  await press(t('Gem som ny visning','Keep as a new view'));const made='Vals · '+t('med becifring','with chords');await page.waitForFunction(x=>$tw.wiki.tiddlerExists(x),made);assert.equal(await field(made),chords);assert.equal(await field('Vals'),right);assert.deepEqual(await page.evaluate(x=>$tw.wiki.getTiddler(x).fields.tags.slice(),made),['Vals']);
  await page.waitForTimeout(1200);await shot('4-view');assert.ok(await page.locator('[data-tiddler-title="Vals"] select option',{hasText:t('med becifring','with chords')}).count()>0,'the new view is in the menu of the tune');
  // A question gets an answer; nothing is changed.
  reply=()=>'ANSWER\nDen går i G.';await card.locator('.huw-ai-work-text textarea').first().fill('Hvilken toneart?');await press(t('Spørg','Ask'));await card.getByText('Den går i G.').waitFor();assert.equal(await field('Vals'),right);
  const before=asked.length,secret=page.locator('[data-tiddler-title="Hemmelig"]').first();await secret.getByRole('button',{name:t('Arbejd med denne tiddler med AI','Work on this tiddler with AI')}).click();await secret.getByText(t(/holdt uden for AI/,/kept away from AI/)).waitFor();assert.equal(await secret.getByRole('button',{name:t('Find og ret fejl','Find and correct mistakes')}).count(),0);assert.equal(asked.length,before);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'not wider than the screen');
  assert.deepEqual(errors,[]);console.log('PASS',lang,width,asked.length+' questions');await page.close();
 }
}finally{await browser.close();server.close();}
