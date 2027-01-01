/** Sing-along in a real browser: introduction, verses, early stop and ending.
 * The local synthesizer plays, so no soundfont or network is needed.
 */
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');

const root=path.resolve(import.meta.dirname,'..');
const plugin=JSON.parse(await readFile(path.join(root,'plugins/abc/dist/plugin.json'),'utf8'));
const html=(await readFile(path.join(root,'editions/silba-atno-repertoire/index.html'),'utf8')).replace(
 /(<script\b[^>]*class=["'][^"']*\btiddlywiki-tiddler-store\b[^"']*["'][^>]*>)([\s\S]*?)(<\/script>)/g,
 (all,open,body,close)=>{const rows=JSON.parse(body);return Array.isArray(rows)?open+JSON.stringify(rows.map(r=>r.title===plugin.title?plugin:r)).replace(/</g,'\\u003c')+close:all;});
const temporary=await mkdtemp(path.join(os.tmpdir(),'abc-sing-'));
const file=path.join(temporary,'index.html');await writeFile(file,html);
const output=path.join(root,'test-results/sing-along');await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
const errors=[];
// Three short verses, a sung pickup and an open last chord.
const verse='|"C"c2 e2|"F"A2 f2|"G"B2 d2|"C"c4|"Am"c2 e2|"F"A2 f2|"C"G2 c2|"G"B3 G|';
const song='X:1\nT:Prøvesang\nM:4/4\nL:1/4\nQ:1/4=400\nK:C\nG'+verse+verse+verse.slice(0,-3)+'|]\n';
const closed=song.replace(/"G"B3\|\]/,'"C"c3|]');
try{
 const page=await (await browser.newContext({viewport:{width:1380,height:1000}})).newPage();page.setDefaultTimeout(30000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>window.$tw&&$tw.wiki&&$tw.rootWidget);
 const play=(source,mix,on,act,shot)=>page.evaluate(async({source,mix,on,act})=>{
  const P='$:/plugins/huwiki/abc/',lib=n=>$tw.modules.execute(P+n);
  const ABC=await lib('loader.js').load(),Sing=lib('sing-along.js');
  if(window.h){window.h.player.destroy();window.h.host.remove();}
  Sing.setOn($tw.wiki,on);
  const host=document.createElement('div');host.style.cssText='position:fixed;left:0;top:0;width:900px;background:#fff;z-index:9999';document.body.appendChild(host);
  const h=window.h={host,log:[],events:[]};
  const config=lib('accompaniment.js').clean(Object.assign({enabled:true,style:'custom',bass:'alternate',chords:'offbeat',drums:'off'},mix));
  h.player=lib('minimal-player.js').mount(host,{ABC,source,fields:{title:'Prøvesang','abc-source':source,'abc-accompaniment':JSON.stringify(config)},wiki:$tw.wiki,mixerTitle:'Prøvesang',mixerButton:true,floatingMixer:()=>true});
  const c=h.player.controller;c.setEngineMode('tiny');h.player.openMixer();
  const own=c.eventCallback;c.eventCallback=e=>{if(e)h.events.push({ms:e.milliseconds,at:performance.now()});return own(e);};
  await c.play();
  {const b=c.midiBuffer,old=b.seek;b.seek=(...x)=>{const t=performance.now(),a=c.midiBuffer.songPosition();const r=old(...x);(h.seeks??=[]).push([x[0],a,performance.now()-t]);return r;};}
  const began=performance.now();h.peak=0;let acted=false;
  while(c.isStarted&&performance.now()-began<40000){
   const b=c.midiBuffer;h.log.push({t:performance.now()-began,lead:!!c.inLead,song:b.songPosition(),ms:c.timer?c.timer.currentMillisecond():0,label:h.player.getMiniMixer().element.querySelector('.huwabc-mini-mixer-verse')?.textContent});
   if(act&&!acted&&b.songPosition()>act.at){acted=true;h.player.getMiniMixer().element.querySelectorAll('.huwabc-mini-mixer-verse-button')[act.button].click();h.armed=h.player.getMiniMixer().element.querySelectorAll('.huwabc-mini-mixer-verse-button')[act.button].getAttribute('aria-pressed');}
   await new Promise(r=>setTimeout(r,15));
  }
  const b=c.midiBuffer,keys=b.getState().output.channels.map(x=>x.part);
  const rms=b.audioBuffers.map(a=>{const d=a.getChannelData(0),n=Math.floor(a.sampleRate*.15),out=[];for(let i=0;i<d.length;i+=n){let s=0;for(let j=i;j<Math.min(d.length,i+n);j++)s+=d[j]*d[j];out.push(Math.sqrt(s/n));}return out;});
  return {seeks:h.seeks,log:h.log,events:h.events,armed:h.armed,keys,rms,lead:b.leadSeconds(),closing:b.closing(),duration:b.duration,took:performance.now()-began};
 },{source,mix,on,act});
 const length=25*.6-.15*0;
 function check(name,r){
  const sung=r.log.filter(x=>!x.lead&&x.ms>200&&x.song>0&&x.song*1000<r.duration*1000-2000);
  const drift=sung.map(x=>Math.abs(x.song*1000-x.ms));
  console.log(name,'lead',r.lead.toFixed(3),'duration',r.duration.toFixed(2),'took',(r.took/1000).toFixed(2),'drift max',Math.max(...drift).toFixed(0),'labels',[...new Set(r.log.map(x=>x.label))].join(' | '),'armed',r.armed||'',JSON.stringify(r.seeks||''));
  drift.sort((a,b)=>a-b);assert.ok(drift[Math.floor(drift.length*.9)]<70,name+': the score follows the sound');
  return r;
 }
 const plain=check('off',await play(song,{},false));assert.equal(plain.lead,0);assert.equal(plain.closing,null);
 const full=check('on',await play(song,{},true));
 assert.ok(Math.abs(full.lead-(4*.6-.15))<.01,'Four bars, with room for the sung pickup');
 assert.ok(full.log.some(x=>x.lead)&&full.closing.follows);
 assert.ok(Math.abs(full.took-plain.took-(full.lead+full.closing.wait)*1000)<400,'Only the introduction and the closing bar are added');
 const two=check('two bars, last chord',await play(song,{introBars:2,tonicEnding:false},true));
 assert.ok(Math.abs(two.lead-(2*.6-.15))<.01);assert.equal(two.closing.follows,false);
 const none=check('no intro',await play(closed,{introBars:0},true));assert.equal(none.lead,0);assert.equal(none.closing.follows,false);
 const stop=check('stop after verse 1',await play(song,{},true,{at:2,button:1}));
 assert.equal(stop.armed,'true');assert.ok(Math.abs(stop.took/1000-(stop.lead+8*.6+.15*0+stop.closing.seconds))<.5,'Stops after the first verse');
 const again=check('verse 1 again',await play(song,{},true,{at:2,button:0}));
 assert.ok(Math.abs(again.took-full.took-8*600)<500,'One verse more');
 const last=check('last verse again',await play(closed,{introBars:0},true,{at:11,button:0}));
 assert.ok(Math.abs(last.took-none.took-8*600)<500,'The last verse once more');
 const muted=check('melody muted',await play(song,{voiceSettings:{0:{mode:'mute',volume:100,instrument:'inherit'}}},true));
 assert.ok(muted.lead>0);
 // Pause in the introduction and go on from the same place.
 const paused=await page.evaluate(async()=>{
  const c=window.h.player.controller,wait=ms=>new Promise(r=>setTimeout(r,ms));
  await c.play();await wait(700);const a=c.midiBuffer.songPosition();c.pause();await wait(300);const b=c.midiBuffer.songPosition(),lead=c.inLead;
  await c.play();await wait(200);const d=c.midiBuffer.songPosition();
  h.player.openMixer();const el=h.player.getMiniMixer().element;el.querySelector('[role=tab][id$="-accompaniment"]').click();
  return {a,b,lead,d,again:c.inLead,text:el.querySelector('.huwabc-mini-mixer-sing').innerText,verse:el.querySelector('.huwabc-mini-mixer-verses').innerText};
 });
 console.log(JSON.stringify(paused));
 assert.ok(paused.a<0&&Math.abs(paused.a-paused.b)<.1&&paused.again&&paused.d>paused.b&&paused.d<paused.b+.5);
 await page.screenshot({path:path.join(output,'mixer.png')});
 assert.deepEqual(errors,[]);
 console.log('sing-along browser smoke passed');
}finally{await browser.close();await rm(temporary,{recursive:true,force:true});}
