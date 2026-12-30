/** Actual browser-input regression for the mixer's contained scrolling tabs. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';

const root=path.resolve(import.meta.dirname,'..');
const fixture=path.resolve(process.env.ABC_MIXER_FIXTURE||path.join(root,'.print-fixture/wiki/bjarke/index.html'));
const out=path.join(root,'test-results/mixer-scroll');await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const title='Easy Money - Partitur',evidence=[];let currentPage;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function close(a,b,message){assert.ok(Math.abs(a-b)<1.1,message+': '+a+' → '+b);}

async function open(touch=false){
 const context=await browser.newContext({viewport:touch?{width:414,height:780}:{width:1440,height:950},hasTouch:touch,isMobile:touch});
 await context.route('**/*',r=>/^(file:|data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const page=await context.newPage();currentPage=page;page.setDefaultTimeout(45000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(fixture).href+'#'+encodeURIComponent(title),{waitUntil:'domcontentloaded',timeout:90000});
 await page.waitForFunction(()=>window.$tw&&$tw.rootWidget&&document.querySelector('.huwabc-paper .abcjs-staff,.bb-notes .abcjs-staff'));
 const source=await page.evaluate(title=>JSON.stringify($tw.wiki.getTiddler(title).fields),title);
 // The real reader opens its mixer; silent buffers keep this scrolling check offline.
 await page.evaluate(()=>{
  const A=$tw.modules.execute('$:/plugins/huwiki/abc/vendor/abcjs.js');let buffer;
  A.synth.CreateSynth=class{async init(opts){this.ctx=opts.audioContext;return {};}async prime(){}getAudioBuffer(){return buffer||(buffer=this.ctx.createBuffer(1,8000*200,8000));}};
 });
 const opener=page.locator('.abcjs-midi-start:visible,.bb-score [aria-keyshortcuts="Shift+Space"]:visible').first();
 const reveal=page.getByRole('button',{name:'Vis betjening',exact:true}).first();await reveal.waitFor({state:'visible'});await reveal.click();
 await opener.click();
 const mini=page.locator('.huwabc-mini-mixer:not([hidden])');await mini.waitFor();
 await mini.locator('.huwabc-mini-mixer-play').click();
 if(await mini.locator('.huwabc-mini-mixer-title').getAttribute('aria-expanded')==='false')await mini.locator('.huwabc-mini-mixer-title').click();
 if(!await mini.evaluate(n=>n.classList.contains('huwabc-mini-mixer--floating')))await mini.locator('.huwabc-mini-mixer-detach').click();
 await mini.getByRole('tab',{name:'Instrumentvisning',exact:true}).click();
 const list=mini.locator('.huwabc-mini-mixer-notation');
 console.log('OPEN',touch?'Chromium mobile touch':'desktop',await page.evaluate(()=>$tw.wiki.getTiddler('$:/plugins/huwiki/abc').fields.version));
 return {context,page,mini,list,errors,source,touch};
}
async function snapshot(t){return t.page.evaluate(()=>{
 const panel=document.querySelector('.huwabc-mini-mixer:not([hidden])'),rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
 return {document:{x:scrollX,y:scrollY},outer:[...document.querySelectorAll('.tc-sidebar-scrollable,.huwrep-book-stage,.huwabc-page-viewport,.bb-notes,.bb-horizontal')].map((n,i)=>({key:i+':'+n.className,x:n.scrollLeft,y:n.scrollTop})),panel:rect(panel),header:rect(panel.querySelector('.huwabc-mini-mixer-header')),tabs:rect(panel.querySelector('.huwabc-mini-mixer-tabs'))};
});}
function unchanged(before,after,label,{chrome=true}={}){
 close(before.document.x,after.document.x,label+' document x');close(before.document.y,after.document.y,label+' document y');
 assert.equal(after.outer.length,before.outer.length,label+' outer scrollers retained');
 for(let i=0;i<before.outer.length;i++){assert.equal(after.outer[i].key,before.outer[i].key);close(before.outer[i].x,after.outer[i].x,label+' '+before.outer[i].key+' x');close(before.outer[i].y,after.outer[i].y,label+' '+before.outer[i].key+' y');}
 if(chrome)for(const part of ['header','tabs'])for(const axis of ['x','y'])close(before[part][axis],after[part][axis],label+' stable '+part+' '+axis);
}
async function metrics(list){return list.evaluate(n=>{const r=n.getBoundingClientRect();return {top:n.scrollTop,left:n.scrollLeft,height:n.clientHeight,total:n.scrollHeight,x:r.x,y:r.y,width:r.width,boxHeight:r.height,overflow:getComputedStyle(n).overflowY};});}
async function wheel(t,locator,dy,dx=0){
 const r=await locator.boundingBox();assert.ok(r&&r.width>0&&r.height>0,'Wheel target is visible');
 await t.page.mouse.move(r.x+Math.min(10,r.width/4),r.y+r.height/2);
 await t.page.mouse.wheel(dx,dy);await delay(180);
}
async function checkedWheel(t,locator,dy,dx,label,change){
 const before=await snapshot(t),old=await metrics(t.list);await wheel(t,locator,dy,dx);const now=await metrics(t.list),after=await snapshot(t);unchanged(before,after,label);
 if(change==='down')assert.ok(now.top>old.top+2,label+' scrolls the active tab down');
 if(change==='up')assert.ok(now.top<old.top-2,label+' scrolls the active tab up');
 if(change==='none')close(old.top,now.top,label+' leaves active tab position');
 evidence.push({label,from:old.top,to:now.top,outerUnchanged:true});
}
async function edge(t,side){
 for(let i=0;i<12;i++){const m=await metrics(t.list);if(side==='top'?m.top<1:m.total-m.height-m.top<1)return;await checkedWheel(t,t.list,side==='top'?-1800:1800,0,'Reach '+side+' edge');}
 assert.fail('Could not reach '+side+' edge through real wheel input');
}
function card(t,label){return t.mini.locator('.huwabc-mini-notation-part').filter({has:t.page.locator('.huwabc-mini-notation-name',{hasText:new RegExp('^'+label+'$')})});}
async function reach(t,target){
 for(let i=0;i<18;i++){
  const n=await metrics(t.list),r=await target.boundingBox(),screen=await t.page.evaluate(()=>({height:innerHeight,width:innerWidth}));assert.ok(r,'Requested control exists');
  const top=Math.max(0,n.y),bottom=Math.min(screen.height,n.y+n.boxHeight);
  if(r.y>=top+3&&r.y+r.height<=bottom-3&&r.x>=Math.max(0,n.x)&&r.x+r.width<=Math.min(screen.width,n.x+n.width)+1)return;
  const delta=r.y<top+3?Math.max(-500,r.y-top-14):Math.min(500,r.y+r.height-bottom+18);
  await checkedWheel(t,t.list,delta,0,'Reach lower notation control');
 }
 assert.fail('Lower notation control was not reachable through wheel scrolling');
}
async function lowerCards(t,label,{changeCapo=false}={}){
 await t.mini.getByRole('tab',{name:'Instrumentvisning',exact:true}).click();
 const m=await metrics(t.list);assert.match(m.overflow,/auto|scroll/);
 const panel=await t.mini.boundingBox();assert.ok(m.y+m.boxHeight<=panel.y+panel.height+1,label+' scroll area fits inside mixer');
 for(const name of ['Electric Guitar','Piano','Bass']){
  const c=card(t,name),summary=c.locator('summary');await reach(t,summary);
  if(!await c.evaluate(n=>n.open))await summary.click();
  for(const field of ['instrument','capo','transpose']){const control=c.locator('.huwabc-mini-notation-'+field);await reach(t,control);assert.ok(await control.isEnabled(),name+' '+field+' reachable');}
 }
 assert.deepEqual(await t.list.locator('details[open] .huwabc-mini-notation-name').allTextContents(),['Electric Guitar','Piano','Bass'],label+' all three lower cards stay open');
 const expanded=await metrics(t.list);assert.ok(expanded.total>expanded.height+100,label+' expanded cards use a real constrained scroll area');
 if(changeCapo){
  const c=card(t,'Bass'),capo=c.locator('.huwabc-mini-notation-capo');await reach(t,capo);await capo.focus();
  const before=await metrics(t.list);await capo.press('ArrowDown');
  await t.page.waitForFunction(()=>{const n=[...document.querySelectorAll('.huwabc-mini-notation-part')].find(n=>n.querySelector('.huwabc-mini-notation-name')?.textContent==='Bass');return n?.querySelector('.huwabc-mini-notation-capo').value==='1';});
  const after=await metrics(t.list);close(before.top,after.top,label+' capo change retains tab scroll');
  assert.equal(await c.evaluate(n=>n.open),true,'Capo change retains open Bass card');
  assert.equal(await capo.evaluate(n=>document.activeElement===n),true,'Capo change retains keyboard focus');
  const field=await capo.boundingBox();assert.ok(field.y>=after.y&&field.y+field.height<=after.y+after.boxHeight+1,'Changed lower capo field remains visible');
  await capo.press('ArrowUp');await t.page.waitForFunction(()=>{const n=[...document.querySelectorAll('.huwabc-mini-notation-part')].find(n=>n.querySelector('.huwabc-mini-notation-name')?.textContent==='Bass');return n?.querySelector('.huwabc-mini-notation-capo').value==='0';});
 }
 evidence.push({label,lowerControlsReachable:true,height:expanded.height,scrollHeight:expanded.total});console.log('PASS',label,'lower cards and fields reachable');
}
async function wheelCases(t,label){
 await edge(t,'top');await checkedWheel(t,t.list,180,0,label+' inner wheel','down');await checkedWheel(t,t.list,-100,0,label+' inner reverse wheel','up');
 await checkedWheel(t,t.list,120,150,label+' diagonal trackpad wheel','down');
 await checkedWheel(t,t.list,0,180,label+' horizontal trackpad wheel','none');
 await edge(t,'bottom');await checkedWheel(t,t.list,700,0,label+' bottom boundary','none');
 await edge(t,'top');await checkedWheel(t,t.list,-700,0,label+' top boundary','none');
 for(const region of ['.huwabc-mini-mixer-header','.huwabc-mini-mixer-tabs'])for(const dy of [400,-400])await checkedWheel(t,t.mini.locator(region),dy,0,label+' chrome '+region+' '+dy,'none');
}
async function shortTab(t,label){
 await t.mini.getByRole('tab',{name:'YouTube',exact:true}).click();const tab=t.mini.locator('.huwabc-mini-mixer-youtube');const m=await metrics(tab);
 assert.ok(m.total<=m.height+1,label+' YouTube tab is shorter than its viewport');
 for(const dy of [500,-500])await checkedWheel(t,tab,dy,0,label+' short tab '+dy,'none');
 await t.mini.getByRole('tab',{name:'Instrumentvisning',exact:true}).click();
}
async function soundPicker(t){
 await t.mini.getByRole('tab',{name:'Stemmer',exact:true}).click();
 await t.mini.locator('.huwabc-mini-mixer-row .huwabc-mini-mixer-instrument').first().click();
 const picker=t.page.locator('.huwabc-mini-sound-picker');await picker.waitFor();
 let before=await snapshot(t),old=await metrics(picker);await wheel(t,picker,120);let now=await metrics(picker);
 assert.ok(now.top>old.top+2,'Native instrument sound picker scrolls through real wheel input');unchanged(before,await snapshot(t),'Native sound picker inner wheel');
 for(const direction of [1,-1]){
  await wheel(t,picker,direction*10000);old=await metrics(picker);before=await snapshot(t);await wheel(t,picker,direction*700);now=await metrics(picker);
  close(old.top,now.top,'Native sound picker boundary');unchanged(before,await snapshot(t),'Native sound picker boundary '+direction);
 }
 await picker.press('Escape');await t.mini.getByRole('tab',{name:'Instrumentvisning',exact:true}).click();
 evidence.push({label:'Native sound picker',innerScroll:true,boundariesContained:true});console.log('PASS native sound picker wheel and both boundaries');
}
async function validate(t){
 const current=await t.page.evaluate(title=>$tw.wiki.getTiddler(title).fields,title),original=JSON.parse(t.source);
 // A real volume drag deliberately persists audio preferences on the tiddler.
 // The authored music and article text must remain byte-for-byte unchanged.
 for(const field of ['abc-source','text'])assert.equal(current[field]===original[field],true,'Scrolling and controls preserve authored '+field);
 assert.deepEqual(t.errors,[]);
}
async function touchDrag(t,session,locator,direction,inset=8){
 const r=await locator.boundingBox(),x=r.x+inset,low=r.y+r.height-22,high=r.y+22;
 const start=direction==='up'?low:high,end=direction==='up'?high:low;
 const hit=await locator.evaluate((node,p)=>{const target=document.elementFromPoint(p.x,p.y);return {inside:node.contains(target),tag:target?.tagName};},{x,y:start});
 assert.ok(hit.inside&&hit.tag!=='IFRAME','Touch gesture starts on the panel-owned scroll area: '+JSON.stringify(hit));
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:start,id:1}]});
 for(let i=1;i<=12;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:start+(end-start)*i/12,id:1}]});await delay(18);}
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(500);
}

try{
 const desktop=await open();
 // Start background scrollers away from their top boundaries so leaks are observable.
 await desktop.page.evaluate(()=>{window.scrollTo(0,120);for(const n of document.querySelectorAll('.huwabc-page-viewport,.bb-notes,.bb-horizontal'))if(n.scrollHeight>n.clientHeight+30)n.scrollTop=Math.min(80,(n.scrollHeight-n.clientHeight)/2);});
 await lowerCards(desktop,'floating desktop',{changeCapo:true});await desktop.page.screenshot({path:path.join(out,'floating-lower-cards.png')});await wheelCases(desktop,'floating desktop');await shortTab(desktop,'floating desktop');await soundPicker(desktop);
 await lowerCards(desktop,'floating lower-card screenshot');await desktop.page.screenshot({path:path.join(out,'floating-lower-cards.png')});
 // A user-resized mixer retains a scroll viewport below the fixed header and tabs.
 const old=await desktop.mini.boundingBox();await desktop.page.mouse.move(old.x+old.width-3,old.y+old.height-3);await desktop.page.mouse.down();await desktop.page.mouse.move(old.x+old.width-3,old.y+old.height-180,{steps:10});await desktop.page.mouse.up();
 const resized=await desktop.mini.boundingBox();assert.ok(resized.height<old.height-90,'Native resize handle reduces mixer height');
 await lowerCards(desktop,'resized floating');await wheelCases(desktop,'resized floating');
 await desktop.page.setViewportSize({width:414,height:740});await lowerCards(desktop,'narrow window');await wheelCases(desktop,'narrow window');await desktop.page.screenshot({path:path.join(out,'narrow-lower-cards.png')});
 await desktop.page.setViewportSize({width:1440,height:760});
 await desktop.page.evaluate(()=>{$tw.wiki.setText('$:/state/sidebar','text',null,'yes');window.scrollTo(0,0);});
 await desktop.mini.locator('.huwabc-mini-mixer-detach').click();
 await desktop.page.waitForFunction(()=>!document.querySelector('.huwabc-mini-mixer:not([hidden])').classList.contains('huwabc-mini-mixer--floating'));
 await lowerCards(desktop,'docked sidebar',{changeCapo:true});await wheelCases(desktop,'docked sidebar');await desktop.page.screenshot({path:path.join(out,'docked-lower-cards.png')});
 await validate(desktop);await desktop.context.close();console.log('PASS real wheel: lower instrument fields, capo refresh, floating/docked, native resize, narrow window, boundaries, short tab, header and diagonal input');

 const mobile=await open(true),session=await mobile.context.newCDPSession(mobile.page);
 await lowerCards(mobile,'Chromium touch setup');await edge(mobile,'top');
 const before=await snapshot(mobile),mobileStart=await metrics(mobile.list);await touchDrag(mobile,session,mobile.list,'up');const after=await metrics(mobile.list);unchanged(before,await snapshot(mobile),'Chromium one-finger inner scroll');assert.ok(after.top>mobileStart.top+10,'Real CDP touch gesture scrolls inner notation');console.log('PASS Chromium touch inner scroll');
 for(const side of ['bottom','top']){await edge(mobile,side);const b=await snapshot(mobile),m=await metrics(mobile.list);await touchDrag(mobile,session,mobile.list,side==='bottom'?'up':'down');unchanged(b,await snapshot(mobile),'Chromium touch '+side+' boundary');close(m.top,(await metrics(mobile.list)).top,'Touch stays at '+side+' boundary');}
 // Native range input still receives a real horizontal touch drag.
 console.log('PASS Chromium touch both boundaries');await mobile.mini.getByRole('tab',{name:'Stemmer',exact:true}).tap();
 const volume=mobile.mini.locator('.huwabc-mini-mixer-row input[type=range]').first(),slider=await volume.boundingBox();
 const range=await volume.evaluate(n=>({value:Number(n.value),min:Number(n.min)||0,max:Number(n.max)||100}));
 const startX=slider.x+8+(slider.width-16)*(range.value-range.min)/(range.max-range.min),endX=slider.x+8+(slider.width-16)*.2,y=slider.y+slider.height/2,rangeBefore=await snapshot(mobile);
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:startX,y,id:1}]});
 for(let i=1;i<=10;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:startX+(endX-startX)*i/10,y,id:1}]});await delay(20);}
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(180);
 const volumeAfter=Number(await volume.inputValue());assert.ok(volumeAfter<range.value-5,'Native volume slider responds to touch dragging: '+range.value+' → '+volumeAfter);unchanged(rangeBefore,await snapshot(mobile),'Native range touch drag');
 await mobile.mini.getByRole('tab',{name:'YouTube',exact:true}).tap();const short=mobile.mini.locator('.huwabc-mini-mixer-youtube'),m=await metrics(short);assert.ok(m.total<=m.height+12,'Mobile YouTube tab is short: '+m.total+' in '+m.height);
 for(const direction of ['up','down']){const b=await snapshot(mobile);// Use the panel padding: an embedded YouTube iframe owns its own input events.
 await touchDrag(mobile,session,short,direction,2);unchanged(b,await snapshot(mobile),'Chromium touch short tab '+direction);}
 await mobile.mini.getByRole('tab',{name:'Instrumentvisning',exact:true}).tap();await lowerCards(mobile,'Chromium touch final');await mobile.page.screenshot({path:path.join(out,'chromium-touch.png')});await validate(mobile);await mobile.context.close();
 console.log('PASS Chromium mobile CDP touch: native inner scrolling, both boundaries and short-panel containment (not a physical iPad test)');
 await writeFile(path.join(out,'results.json'),JSON.stringify({fixture,evidence,touch:'Chromium mobile CDP'},null,2));
}catch(error){if(currentPage&&!currentPage.isClosed())await currentPage.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});await writeFile(path.join(out,'results.json'),JSON.stringify({fixture,evidence,failure:String(error)},null,2));throw error;}
finally{await browser.close();}
