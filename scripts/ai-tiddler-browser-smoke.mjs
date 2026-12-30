// ✨ in a tiddler's toolbar, in an installed Chrome with a simulated model. No real AI is asked.
// CHROME=/path/to/chrome node scripts/ai-tiddler-browser-smoke.mjs [folder for pictures]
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
 if(path==='/_forgeshare/bridge/generate'){const x=JSON.parse(body);asked.push(x);const said=await reply(x.messages.at(-1).content);if(said===null){res.statusCode=502;return send({error:'The AI is resting. / AI’en holder pause.'});}return send({ok:true,content:said});}
 try{res.end(await readFile(join(root,normalize(path))));}catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome'});
try{
 const choices=await loadChoices(base+'/assembler/'),core=await readFile(join(root,'core/empty.html'),'utf8');
 const page1="! Mødet\n\nVi snakede om [[turen|Clarksdale]] og ''musiken''.\n\n<<list-links filter:\"[tag[Tur]]\">>\n";
 for(const [lang,width,edition] of [['da',1024,'ai'],['en',390,'hupedia']]){
  const da=lang==='da',t=(d,e)=>da?d:e;asked=[];
  wiki=assembleHtml(core,[...(await composeWiki({choices,editionId:edition,packageTitles:['$:/plugins/huwiki/ai'],language:da?'da-DK':'en-GB'})).tiddlers.filter(x=>x.title!=='$:/DefaultTiddlers'),
   {title:'Notat',text:page1,tags:'Møder'},{title:'Tur',text:'x',tags:'Tur'},{title:'Tom'},{title:'Billede',type:'image/png',text:'iVBORw0KGgo='},{title:'Privat',text:'hemmeligt','ai-exclude':'yes'},{title:'$:/DefaultTiddlers',text:'Notat Tom Billede Privat'}]);
  const page=await browser.newPage({viewport:{width,height:1000}}),errors=[],dialogs=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{if(d.type()!=='beforeunload')dialogs.push(d.message());d.accept();});
  await page.goto(base+'/wiki.html');const card=n=>page.locator(`[data-tiddler-title="${n}"]`),press=(c,n)=>card(c).getByRole('button',{name:n,exact:true}).click(),text=n=>page.evaluate(n=>$tw.wiki.getTiddlerText(n),n),shot=async n=>{if(pictures)await card('Notat').screenshot({path:join(pictures,`work-${lang}-${n}.png`)});};
  const star=n=>card(n).getByRole('button',{name:t('Arbejd med denne tiddler med AI','Work on this tiddler with AI')});
  await star('Notat').click();await card('Notat').getByText(/✓ Google Gemini · test-model/).waitFor();await shot('1-open');
  assert.equal(await star('Billede').count(),0,'not for pictures');
  // Correct: a proposal first, then the change, then undo.
  const fixed=page1.replace('snakede','snakkede').replace("''musiken''","''musikken''");reply=()=>'```\n'+fixed+'\n```';
  await press('Notat',t('Ret stavefejl','Correct spelling'));await card('Notat').locator('.huw-ai-work-diff ins').first().waitFor();await shot('2-proposal');assert.equal(await text('Notat'),page1);
  await press('Notat',t('Erstat teksten','Replace the text'));await card('Notat').getByText(t('✓ Teksten er ændret.','✓ The text is changed.')).waitFor();assert.equal(await text('Notat'),fixed);await shot('3-changed');
  assert.deepEqual(await page.evaluate(()=>$tw.wiki.getTiddler('Notat').fields.tags.slice()),['Møder']);
  await press('Notat',t('Fortryd','Undo'));assert.equal(await text('Notat'),page1);
  // What disappears is pointed out, and a text changed meanwhile is not overwritten.
  reply=()=>'! Mødet\n\nKort.';await press('Notat',t('Forkort','Shorten'));await card('Notat').getByText(/\[\[Clarksdale\]\].*<<list-links/).waitFor();
  await page.evaluate(()=>$tw.wiki.setText('Notat','text',null,'andet'));await press('Notat',t('Erstat teksten','Replace the text'));await card('Notat').getByText(t(/er ændret, siden/,/has changed since/)).waitFor();assert.equal(await text('Notat'),'andet');
  await press('Notat',t('Kassér','Discard'));
  // Tags, a question, and a page written from nothing.
  reply=()=>'{"tags":["Tur","Møder","Blues","$:/x"]}';await press('Notat',t('Foreslå tags','Suggest tags'));await card('Notat').locator('.huw-ai-work-tag').nth(1).waitFor();await shot('4-tags');await card('Notat').locator('.huw-ai-work-tag input').nth(1).uncheck();await press('Notat',t('Tilføj tags','Add tags'));assert.deepEqual(await page.evaluate(()=>$tw.wiki.getTiddler('Notat').fields.tags.slice()),['Møder','Tur']);
  reply=q=>/Hvad mangler/.test(q)?'ANSWER\nEn dato.':'CHANGE\nNy tekst';await card('Notat').locator('textarea').first().fill('Hvad mangler?');await press('Notat',t('Spørg','Ask'));await card('Notat').getByText('En dato.').waitFor();assert.equal(await text('Notat'),'andet');await shot('5-answer');
  await star('Tom').click();await card('Tom').getByText(/✓ Google/).waitFor();assert.equal(await card('Tom').getByRole('button',{name:t('Forkort','Shorten')}).count(),0);await card('Tom').locator('textarea').first().fill('Skriv noget');await press('Tom',t('Spørg','Ask'));await press('Tom',t('Indsæt teksten','Insert the text'));assert.equal(await text('Tom'),'Ny tekst');
  // Work is shown, can be stopped, and a failure is told with a way on.
  let release;reply=()=>new Promise(done=>{release=()=>done('sent svar');});const now=await text('Notat');await press('Notat',t('Ret stavefejl','Correct spelling'));await card('Notat').getByText(t('test-model arbejder …','test-model is working …')).waitFor();await page.waitForTimeout(500);await shot('6-working');await press('Notat','Stop');await card('Notat').getByText(t('Stoppet. Intet er ændret.','Stopped. Nothing is changed.')).waitFor();release();
  reply=()=>null;await press('Notat',t('Ret stavefejl','Correct spelling'));await card('Notat').getByText(t('⚠ test-model kunne ikke løse opgaven.','⚠ test-model could not do it.')).waitFor();await card('Notat').getByText(t(/holder pause/,/is resting/)).waitFor();await shot('7-failed');
  reply=()=>'andet, rettet';await press('Notat',t('Prøv igen','Try again'));await card('Notat').locator('.huw-ai-work-diff ins').first().waitFor();assert.equal(await text('Notat'),now);await press('Notat',t('Kassér','Discard'));
  // Translated into a new tiddler; the old one stays.
  reply=()=>'other';await press('Notat',t('Oversæt til','Translate to'));await press('Notat',t('Gem som ny tiddler','Keep as a new tiddler'));await page.waitForFunction(()=>$tw.wiki.getTiddlers().some(t=>/^Notat · /.test(t)));assert.equal(await text('Notat'),'andet');
  const before=asked.length;await star('Privat').click();await card('Privat').getByText(t(/holdt uden for AI/,/kept away from AI/)).waitFor();assert.equal(asked.length,before);assert.doesNotMatch(JSON.stringify(asked),/hemmeligt/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'not wider than the screen');
  await press('Notat',t('Tal om den i chatten','Talk about it in the chat'));await page.locator('.huwiki-ai-chat-library').first().waitFor();
  await star('Notat').click();await card('Notat').locator('.huw-ai-work').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);assert.deepEqual(dialogs,[]);console.log('PASS',lang,width,edition,asked.length+' questions');await page.close();
 }
}finally{await browser.close();server.close();}
