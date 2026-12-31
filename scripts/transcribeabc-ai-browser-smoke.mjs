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
import {Vault} from '../plugins/forgeshare/helper/Vault.mjs';
import {installBridge} from '../plugins/forgeshare/helper/Bridge.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=fileURLToPath(new URL('../',import.meta.url)),pictures=process.argv[2];
let wiki='',approved=true,more=false,trouble=null;const asked=[],efforts=[];
const answer=['[["\\"G\\"B4 d4","[DG]8","G,4 D,4"],["\\"Am\\"c4 \\"D\\"A4","[EA]4 [DF]4","A,,4 D,4"],["\\"G\\"B2 c2 d2 B2","[DG]8","G,4 B,,4"],["\\"D\\"A8","[DF]8","D,4 D,4"],["\\"C\\"e4 \\"G\\"d4","[EG]4 [DG]4","C,4 G,,4"],["\\"C\\"c4 \\"G\\"B4","[EG]4 [DG]4","C,4 G,4"],["\\"D\\"A2 B2 c2 A2","[DF]8","D,4 D,4"],["\\"G\\"G8","[B,D]8","G,,8"]]'].map(x=>JSON.parse(x))[0];
// The same in the form that is asked for. The older form, ABC, is still read.
const names=[["B4:4 D5:4","D4+G4:8","G3:4 D3:4"],["C5:4 A4:4","E4+A4:4 D4+F#4:4","A2:4 D3:4"],["B4:2 C5:2 D5:2 B4:2","D4+G4:8","G3:4 B2:4"],["A4:8","D4+F#4:8","D3:4 D3:4"],["E5:4 D5:4","E4+G4:4 D4+G4:4","C3:4 G2:4"],["C5:4 B4:4","E4+G4:4 D4+G4:4","C3:4 G3:4"],["A4:2 B4:2 C5:2 A4:2","D4+F#4:8","D3:4 D3:4"],["G4:8","B3+D4:8","G2:8"]];
const plain=bar=>({bar,chords:[["G",1]],voices:names[bar-1]});
// Bar 2 is too short the first time, and bar 7 every time.
function model(messages){
 asked.push(messages);const last=messages.at(-1).content,again=/not right yet/.test(last);
 const bars=again?[...last.matchAll(/^bar (\d+), voice/gm)].map(m=>+m[1]):(([a,b])=>Array.from({length:b-a+1},(x,i)=>a+i))(/Write bars (\d+) to (\d+)/.exec(last).slice(1).map(Number));
 return '```json\n'+JSON.stringify({bars:bars.map(bar=>({bar,voices:answer[bar-1].map((v,i)=>i===0&&(bar===7||bar===2&&!again)?'c2':v)}))})+'\n```';
}
const server=createServer(async(req,res)=>{
 const path=decodeURIComponent(new URL(req.url,'http://x').pathname);let body='';for await(const c of req)body+=c;
 const send=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
 if(path==='/wiki.html'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(wiki);}
 if(path==='/_forgeshare/bridge/pair')return send({code:'AB12CD34'});
 if(path.startsWith('/_forgeshare/')&&approved==='locked'){res.statusCode=502;return send({error:'Choose Always Allow. / Vælg Tillad altid.'});}
 if(path.startsWith('/_forgeshare/')&&!approved){res.statusCode=403;return send({error:'x'});}
 if(path==='/_forgeshare/bridge/connections')return send({...(trouble?{perMinute:30}:{}),connections:[{id:'c1',name:'Min Gemini',provider:'gemini',model:'test-model',hasKey:true},...(more?[{id:'c2',name:'OpenAI',provider:'openai',model:'other',hasKey:true}]:[])]});
 if(path==='/_forgeshare/bridge/generate'){const x=JSON.parse(body);assert.equal(x.consent,true);efforts.push(x.effort);if(trouble)return trouble(x.messages,send,res);return send({ok:true,content:model(x.messages)});}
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
  await card('Two Lamps').getByRole('button',{name:da?/Arbejd med denne tiddler/:/Work on this tiddler/}).click();
  const panel=card('Two Lamps').locator('.forge-voices-panel');await panel.waitFor();assert.equal(await page.getByText('work-panel').count(),0);assert.equal(await card('Two Lamps').locator('.forge-voices').count(),1);
  if(way==='none')await panel.locator('select').nth(2).selectOption('wiki');else await panel.getByText(way==='vault'?/Min Gemini · test-model/:/LM Studio · local-test/).waitFor();
  await shot('panel');await panel.getByRole('button',{name:da?'Skriv stemmerne':'Write the voices'}).click();
  const title='Two Lamps · 3 '+(da?'stemmer':'voices');await card(title).locator('.forge-score-bar').first().waitFor({timeout:60000}).catch(async e=>{throw Error('no card: '+await panel.innerText()+' '+errors);});
  await page.waitForTimeout(700);await shot('result');
  const fields=await page.evaluate(t=>({...$tw.wiki.getTiddler(t).fields}),title);
  const count=await page.evaluate(abc=>$tw.modules.execute('$:/plugins/huwiki/abc/vendor/abcjs.js').parseOnly(abc)[0].warnings||[],fields['abc-source']);assert.deepEqual(count,[]);
  if(way==='none'){assert.equal(asked.length,0);assert.equal(asks.length,0);}
  else{
   assert.equal(asks.length,0,'one press is enough');assert.equal(asked.length,way==='manual'?6:4,'two corrections; a local model is given two bars at a time');
   assert.ok(!JSON.stringify(asked).includes('SUQz')&&JSON.stringify(asked).length<60000,'no sound is sent');
   assert.match(fields['abc-source'],/\[V:1\] "G"B4 d4 \| "Am"c4 "D"A4/);assert.match(fields.text,da?/7 af 8 takter. I takt 7 står/:/7 of 8 bars\. The wiki's own draft is in bar 7/);assert.match(fields.text,/Two Lamps/);
   const heard=/(\d+) (?:af|of) (\d+) (?:toner|notes)/.exec(fields.text);assert.ok(heard[1]/heard[2]>.9,fields.text);
  }
  assert.equal(JSON.parse(fields['repertoire-audio-sync']).length,8);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'not wider than the screen');
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  console.log('PASS',lang,width,way,'·',fields.text.replace(/\n+/g,' '));await page.close();
 }
 {
  // The real vault and bridge of ForgeShare, with simulated AI services.
  let saved={},mine=false;const outbound=[],questions=[];let answerNow=null;
  const vault=new Vault({root:await mkdtemp(join(tmpdir(),'voices-vault-')),lock:async()=>()=>{},store:{read:async()=>structuredClone(saved),write:async v=>{saved=structuredClone(v);}},library:async()=>({entries:[{id:'w1',name:'TranscribeABC AI',kind:'folder'}]}),
   fetcher:async(url,o)=>{outbound.push(url);const j=x=>new Response(JSON.stringify(x));if(/models(\?|$)/.test(url))return j(url.includes('googleapis')?{models:[{name:'models/gemini-3.8-flash'},{name:'models/gemini-4-hydrogen'}]}:{data:[{id:'gpt-6-luna'},{id:'gpt-5.4-mini'}]});
    const body=JSON.parse(o.body);return j(url.includes('googleapis')?{candidates:[{content:{parts:[{text:model([{content:body.contents.at(-1).parts[0].text}])}]}}]}:{choices:[{message:{content:model(body.messages)}}]});}});
  await vault.saveConnection({name:'Google Gemini',provider:'gemini',model:'gemini-3.8-flash',secret:'gem-private'});
  const ask=(kind,message,choices)=>new Promise(done=>{questions.push(message);answerNow=()=>done(choices[0]);}),t=(en,da)=>da,servers=[];
  const open=async()=>{const own=createServer((q,r)=>{r.setHeader('Content-Type','text/html;charset=utf-8');r.end(wiki);});await new Promise(done=>own.listen(0,'127.0.0.1',done));servers.push(own);const origin='http://127.0.0.1:'+own.address().port;
   installBridge(own,async(op,token,input,who)=>{if(op!=='pair')return vault.call('w1',token,op,input,who);const {id,...r}=await vault.pair('w1',input.label,token);if(id)vault.askOwner(id,ask,t);return {...r,shown:!!id};},{origins:()=>[origin],name:()=>'0123456789abcdef',trust:()=>mine?{login:'',local:origin}:null});return origin;};
  wiki=assembleHtml(core,(await composeWiki({choices,editionId:'transcribeabc-ai',language:'da-DK'})).tiddlers);
  const context=await browser.newContext({viewport:{width:1280,height:1100}}),page=await context.newPage(),dialogs=[],errors=[];page.on('dialog',d=>{if(d.type()!=='beforeunload')dialogs.push(d.message());d.accept();});page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  const both=async origin=>{await page.goto(origin);await page.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[HUWiki AI · Forbindelser]] [[Two Lamps]]'}));},status=page.locator('.huw-ai-connection-status').first(),lamps=page.locator('[data-tiddler-title="Two Lamps"]'),shot=async n=>{if(pictures)await status.screenshot({path:join(pictures,'simple-'+n+'.png')});};
  const list=status.locator('select').first(),options=()=>list.locator('option').allTextContents();
  await both(await open());const start=status.getByRole('button',{name:"Brug mine AI'er fra ForgeShare"});await start.waitFor();await shot('1-start');assert.equal(await status.locator('input[type=password]').isVisible(),false);
  await lamps.getByRole('button',{name:/Arbejd med denne tiddler/}).click();await lamps.locator('.forge-voices').getByRole('button',{name:"Brug mine AI'er fra ForgeShare"}).waitFor();
  // One press in the wiki, one press in ForgeShare.
  await start.click();await status.getByText(/Tryk Tillad/).waitFor();await shot('2-waiting');assert.equal(questions.length,1);assert.match(questions[0],/“TranscribeABC AI” i Chrome · Linux/);answerNow();
  await list.waitFor();assert.deepEqual(await options(),['✓ Google Gemini','Egen nøgle eller egen server …']);await status.locator('select').nth(1).locator('option',{hasText:'gemini-4-hydrogen'}).waitFor({state:'attached'});await shot('3-ready');
  // A new AI in ForgeShare turns up by itself, and changing between them asks nothing.
  await vault.saveConnection({name:'OpenAI',provider:'openai',model:'gpt-6-luna',secret:'open-private'});await list.locator('option',{hasText:'OpenAI'}).waitFor({state:'attached'});
  for(const [name,m] of [['OpenAI','gpt-6-luna'],['Google Gemini','gemini-3.8-flash'],['OpenAI','gpt-6-luna']]){await list.selectOption({label:'✓ '+name});await page.waitForFunction(m=>document.querySelectorAll('.huw-ai-connection-status select')[1]?.value===m,m);}
  await status.locator('select').nth(1).locator('option',{hasText:'gpt-5.4-mini'}).waitFor({state:'attached'});await status.locator('select').nth(1).selectOption('gpt-5.4-mini');
  await list.selectOption('own');assert.equal(await status.locator('input[type=password]').isVisible(),true);await shot('4-own-key');await list.selectOption({label:'✓ OpenAI'});await shot('5-openai');
  assert.equal(questions.length,1,'one question in all');assert.equal(saved.grants.length,1);
  // Another address after a restart: still allowed, and the choice is remembered in the wiki.
  const choice=await page.evaluate(()=>$tw.wiki.getTiddler('$:/config/huwiki/ai/choice').fields.text);assert.doesNotMatch(choice,/private/);
  wiki=assembleHtml(core,[...(await composeWiki({choices,editionId:'transcribeabc-ai',language:'da-DK'})).tiddlers,{title:'$:/config/huwiki/ai/choice',type:'application/json',text:choice}]);
  await both(await open());await list.waitFor();assert.equal(await list.locator('option:checked').textContent(),'✓ OpenAI');assert.equal(await status.locator('select').nth(1).inputValue(),'gpt-5.4-mini');assert.equal(questions.length,1);
  await lamps.getByRole('button',{name:/Arbejd med denne tiddler/}).click();await lamps.locator('.forge-voices').getByText(/OpenAI · gpt-5.4-mini/).waitFor();assert.equal(await lamps.locator('label',{hasText:'Tænketid'}).isVisible(),false,'gpt-5.4-mini does not think unasked');await status.locator('select').nth(1).selectOption('gpt-6-luna');await lamps.locator('.forge-voices').getByText(/OpenAI · gpt-6-luna/).waitFor();assert.equal(await lamps.locator('label',{hasText:'Tænketid'}).isVisible(),true);await status.locator('select').nth(1).selectOption('gpt-5.4-mini');await lamps.locator('.forge-voices').getByText(/OpenAI · gpt-5.4-mini/).waitFor();outbound.length=0;await lamps.getByRole('button',{name:'Skriv stemmerne'}).click();
  await page.locator('[data-tiddler-title="Two Lamps · 3 stemmer"] .forge-score-bar').first().waitFor({timeout:60000});assert.ok(outbound.every(u=>u.startsWith('https://api.openai.com/')));
  assert.deepEqual(dialogs,[]);assert.deepEqual(errors,[]);assert.doesNotMatch(await page.content(),/gem-private|open-private/);
  // On the owner's own devices there is nothing to press at all.
  mine=true;const fresh=await browser.newContext(),own=await fresh.newPage();own.setDefaultTimeout(20000);await own.goto(await open());await own.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[Two Lamps]]'}));
  await own.locator('[data-tiddler-title="Two Lamps"]').getByRole('button',{name:/Arbejd med denne tiddler/}).click();await own.locator('.forge-voices').getByText(/✓ OpenAI · gpt-5.4-mini/).waitFor();assert.equal(await own.getByRole('button',{name:'Skriv stemmerne'}).isEnabled(),true);assert.equal(questions.length,1);await fresh.close();
  console.log('PASS real ForgeShare vault: one approval, two AIs, new address, no dialogs, and none at all on own devices');for(const s of servers){s.close();s.closeAllConnections();}await context.close();
 }
 {
  // What the reader sees while the AI works, and when it cannot do it.
  wiki=assembleHtml(core,(await composeWiki({choices,editionId:'transcribeabc-ai',language:'da-DK'})).tiddlers);
  const page=await browser.newPage({viewport:{width:1024,height:1000}}),errors=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto(base+'/wiki.html');
  const card=page.locator('[data-tiddler-title="Two Lamps"]'),voices=card.locator('.forge-voices'),star=card.getByRole('button',{name:/Arbejd med denne tiddler/}),press=n=>voices.getByRole('button',{name:n,exact:true}).click(),shot=async n=>{if(pictures)await card.locator('.huw-ai-work').screenshot({path:join(pictures,'job-'+n+'.png')});},cards=()=>page.evaluate(()=>$tw.wiki.filterTiddlers('[has[voices-from]!title[Two Lamps · answer]]').length);
  let release,left=0;trouble=(m,send,res)=>new Promise(done=>{res.on('close',()=>{if(!res.writableEnded)left++;});release=()=>{send({ok:true,content:model(m)});done();};});
  await star.click();await voices.getByText(/✓ Min Gemini/).waitFor();await press('Skriv stemmerne');await voices.getByText(/test-model fordeler tonerne: takt 1–4 af 8/).waitFor();
  assert.equal(await voices.getByRole('button',{name:'Skriv stemmerne'}).isEnabled(),false);assert.equal(await card.locator('.huw-ai-work-busy').count(),1);await page.waitForTimeout(1500);assert.match(await voices.locator('.huw-ai-progress-time').textContent(),/0:0[1-9]/);await shot('1-working');
  // Closed and opened again: the same work is shown.
  await star.click();await voices.waitFor({state:'detached'});assert.equal(await card.locator('.huw-ai-work-busy').count(),1);await star.click();await voices.getByText(/takt 1–4 af 8/).waitFor();release();await voices.getByText(/takt 5–8 af 8/).waitFor().catch(async()=>{release();await voices.getByText(/takt 5–8 af 8/).waitFor();});assert.equal(await voices.locator('.huw-ai-progress-fill').evaluate(n=>n.style.width),'50%');await shot('2-half');
  await press('Stop');await voices.getByText('Stoppet. Der er ikke lavet noget kort.').waitFor();for(let i=0;i<40&&!left;i++)await page.waitForTimeout(50);assert.equal(left,1,'the question is broken off');release();assert.equal(await cards(),0);assert.equal(await card.locator('.huw-ai-work-busy').count(),0);
  let times=0;trouble=(m,send)=>{times++;send({ok:true,content:'Beklager, det kan jeg ikke.'});};await press('Skriv stemmerne');await voices.getByText('⚠ test-model kunne ikke løse opgaven.').waitFor();assert.equal(times,3,'gives up soon');await shot('3-failed');assert.equal(await cards(),0);
  trouble=(m,send,res)=>{res.statusCode=502;send({error:'The balance is used. / Saldoen er brugt.'});};await press('Prøv igen');await voices.getByText('Saldoen er brugt.').waitFor();assert.equal(await cards(),0);
  trouble=(m,send,res)=>res.destroy();await press('Prøv igen');await voices.getByText(/Forbindelsen blev afbrudt/).waitFor();
  // Three good bars of eight: no card unless the reader wants it.
  trouble=(m,send)=>{const x=JSON.parse(model(m).replace(/```(json)?/g,''));x.bars.forEach(b=>{if(b.bar>3)b.voices[2]='c';});send({ok:true,content:JSON.stringify(x)});};await press('Prøv igen');await voices.getByText('Kun 2 af 8 takter blev brugbare.').or(voices.getByText('Kun 3 af 8 takter blev brugbare.')).waitFor();await shot('4-partly');assert.equal(await cards(),0);
  await press('Gem udkastet alligevel');await page.locator('[data-tiddler-title="Two Lamps · 3 stemmer"] .forge-score-bar').first().waitFor();assert.match(await page.evaluate(()=>$tw.wiki.getTiddlerText('Two Lamps · 3 stemmer')),/⚠ AI'en klarede [23] af 8 takter/);
  trouble=(m,send)=>send({ok:true,content:'nej'});await star.click();await voices.getByText(/✓ Min Gemini/).waitFor();await press('Skriv stemmerne');await press('Lad wikien selv skrive et udkast');await page.locator('[data-tiddler-title="Two Lamps · 3 stemmer 2"] .forge-score-bar').first().waitFor();
  // Another AI is chosen while the first one works. ForgeShare is still busy with it for a while.
  more=true;let busy=true;const by=[];trouble=(m,send,res)=>{by.push(m);if(by.length===1)return new Promise(()=>{});if(busy){res.statusCode=502;return send({error:'Wait for the previous answer / Vent på det forrige svar'});}return send({ok:true,content:model(m)});};
  await star.click();await voices.getByText(/✓ Min Gemini/).waitFor();await press('Skriv stemmerne');await voices.getByText(/test-model fordeler tonerne/).waitFor();
  await page.evaluate(()=>{const k='huwiki-ai-settings-v0.1',s=JSON.parse(localStorage.getItem(k)||'{}');s.connectionMode='vault';s.vaultId='c2';localStorage.setItem(k,JSON.stringify(s));window.dispatchEvent(new Event('huwiki-ai-connection-change'));});
  await voices.getByText(/✓ OpenAI · other/).waitFor();await voices.getByText(/Stoppet/).waitFor();assert.equal(await voices.getByRole('button',{name:'Skriv stemmerne'}).isEnabled(),true);
  await press('Skriv stemmerne');await voices.getByText(/Venter på, at ForgeShare bliver færdig/).waitFor();await shot('5-waiting');busy=false;await page.locator('[data-tiddler-title="Two Lamps · 3 stemmer 3"] .forge-score-bar').first().waitFor();assert.match(await page.evaluate(()=>$tw.wiki.getTiddlerText('Two Lamps · 3 stemmer 3')),/OpenAI \(other\)/);more=false;
  // Rests of the right length are no answer when the wiki hears notes. Asked again, it writes them. One bar is a unit short, and is made to fit.
  const span=m=>{const r=/Write bars (\d+) to (\d+)/.exec(m[1].content);return Array.from({length:r[2]-r[1]+1},(x,i)=>Number(r[1])+i);};let turns=0;
  trouble=(m,send)=>{turns++;const again=m.length>2,bars=span(m).map(b=>again||b>4?plain(b):{bar:b,voices:['-:8','-:8','-:8']});for(const b of bars)if(b.bar===7)b.voices=['A4:2 B4:2 C5:2 A4:1',...b.voices.slice(1)];send({ok:true,content:JSON.stringify({bars})});};
  await star.click();await voices.getByText(/✓ OpenAI/).or(voices.getByText(/✓ Min Gemini/)).waitFor();await press('Skriv stemmerne');await page.locator('[data-tiddler-title="Two Lamps · 3 stemmer 4"] .forge-score-bar').first().waitFor();const good=await page.evaluate(()=>({...$tw.wiki.getTiddler('Two Lamps · 3 stemmer 4').fields}));
  assert.equal(turns,4);assert.match(good['abc-source'],/\[V:1\] "G"B4 d4 \| "G"c4 A4 /);assert.match(good['abc-source'],/A2 B2 c2 A2 \| /);assert.match(good.text,/I takt 7 passede længden ikke helt/);assert.doesNotMatch(good.text,/⚠/);
  // Only rests, also when asked again: that is not a result.
  trouble=(m,send)=>send({ok:true,content:JSON.stringify({bars:span(m).map(b=>({bar:b,voices:['z8','z8','z8']}))})});await star.click();await voices.getByRole('button',{name:'Skriv stemmerne'}).waitFor();await page.waitForFunction(()=>!document.querySelector('[data-tiddler-title="Two Lamps"] .forge-voices-write:not([hidden])').disabled);await press('Skriv stemmerne');await voices.getByText(/kunne ikke løse opgaven/).waitFor();
  // Long thinking is a choice for Gemini. It is told on the card.
  trouble=null;more=false;await page.reload();if(!await voices.count())await star.click();await voices.getByText(/✓ Min Gemini/).waitFor();const care=voices.locator('label',{hasText:'Tænketid'});assert.equal(await care.isVisible(),true);
  for(const [value,want,said] of [['long',undefined,/, lang tænketid\)/],['fast','low',/test-model\)\./]]){efforts.length=0;if(!await voices.count())await star.click();await voices.getByText(/✓ Min Gemini/).waitFor();await care.locator('select').selectOption(value);const before=await cards();await press('Skriv stemmerne');await page.waitForFunction(n=>$tw.wiki.filterTiddlers('[has[voices-from]!title[Two Lamps · answer]]').length>n,before);
   assert.ok(efforts.length&&efforts.every(e=>e===want),String(efforts));assert.match(await page.evaluate(()=>$tw.wiki.getTiddlerText($tw.wiki.filterTiddlers('[has[voices-from]!title[Two Lamps · answer]!sort[modified]limit[1]]')[0])),said);}
  // The Mac asks for the keychain: the panel says so, and goes on by itself.
  approved='locked';await page.reload();await star.click();await voices.getByText('Vælg Tillad altid.').waitFor();await card.locator('.huw-ai-work-text').first().getByText('Vælg Tillad altid.').waitFor({state:'attached'});approved=true;await voices.getByText(/✓ /).waitFor();assert.equal(await voices.getByRole('button',{name:'Skriv stemmerne'}).isEnabled(),true);
  trouble=null;assert.deepEqual(errors,[]);console.log('PASS progress, stop, and four ways to fail');await page.close();
 }
 {
  // An ordinary file, without ForgeShare: the same list, with one's own key.
  const page=await browser.newPage(),file=join(await mkdtemp(join(tmpdir(),'voices-')),'wiki.html');await writeFile(file,wiki);page.setDefaultTimeout(20000);await page.goto('file://'+file);
  await page.evaluate(()=>$tw.wiki.addTiddler({title:'$:/StoryList',list:'[[HUWiki AI · Forbindelser]]'}));const status=page.locator('.huw-ai-connection-status').first();
  await status.locator('input[type=password]').waitFor();assert.equal(await status.locator('input[type=password]').isVisible(),true);
  if(pictures)await status.screenshot({path:join(pictures,'choice-file.png')});console.log('PASS without ForgeShare: own key');await page.close();
 }
}finally{await browser.close();server.close();}
