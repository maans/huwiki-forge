import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const override=process.env.ABC_EDITOR_SELECTION_URL,base=path.resolve('.print-fixture');
let server;
if(!override){server=createServer(async(req,res)=>{try{const file=path.resolve(base,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(base+path.sep))throw Error('path');res.setHeader('Content-Type','text/html');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));}
const url=override||'http://127.0.0.1:'+server.address().port+'/wiki/bjarke/',origin=new URL(url).origin;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
await mkdir('test-results/printing',{recursive:true});let page;
try{
 page=await browser.newPage({viewport:{width:1180,height:820}});page.setDefaultTimeout(45000);
 await page.route('**/*',r=>r.request().url().startsWith('file:')||r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url+'#EditorSelectionEmpty',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.$tw&&$tw.rootWidget);
 await page.evaluate(async()=>{
  const get=name=>$tw.modules.execute('$:/plugins/huwiki/abc/'+name+'.js'),A=await get('loader').load();
  window.editorProbe={renders:0,parses:0,selectionTimes:[],events:[]};
  for(const [method,key] of [['renderAbc','renders'],['parseOnly','parses']]){const original=A[method];A[method]=function(...args){editorProbe[key]++;return original.apply(this,args);};}
  const assist=get('source-assist'),mount=assist.mount;assist.mount=function(...args){const result=mount.apply(this,args),select=result.setSelection;result.setSelection=function(...ranges){const start=performance.now(),out=select.apply(this,ranges);editorProbe.selectionTimes.push(performance.now()-start);return out;};return result;};
  $tw.wiki.addTiddler({title:'$:/StoryList',list:['Easy Money - Partitur']});
 });
 const reader=page.locator('.huwabc-score-reader');await reader.locator('svg .abcjs-staff').first().waitFor({state:'attached'});
 const reveal=reader.getByRole('button',{name:'Vis betjening',exact:true});if(await reveal.isVisible())await reveal.click();
 await reader.locator('.huwabc-ensemble-options-button').click();
 await reader.getByRole('button',{name:'Rediger viste stemmer',exact:true}).click();
 const editor=page.locator('.huwabc-edit-workshop');await editor.locator('[data-huwabc-item]').first().waitFor({state:'attached'});
 const area=editor.locator('textarea.huwabc-code');await area.waitFor({state:'attached'});
 assert.equal(await editor.locator('.huwabc-inspector-placement').inputValue(),'inline','New editors default to the stable source column');
 const initial=await page.evaluate(()=>{
  const root=document.querySelector('.huwabc-edit-workshop'),controls=root.querySelector('.huwabc-selection'),preview=root.querySelector('.huwabc-edit-preview');window.editorControls=controls;
  for(const type of ['pointerdown','pointerup']){let start=0;root.addEventListener(type,()=>start=performance.now(),true);preview.addEventListener(type,()=>editorProbe.events.push({type,ms:performance.now()-start}));}
  return {renders:editorProbe.renders,parses:editorProbe.parses,chars:root.querySelector('textarea.huwabc-code').value.length,items:preview.querySelectorAll('[data-huwabc-item]').length};
 });
 assert.ok(initial.chars>50000&&initial.items>8000,'Use the complete Easy Money score with its actual many-voice editor');
 async function state(){return page.evaluate(()=>{
  const root=document.querySelector('.huwabc-edit-workshop'),area=root.querySelector('textarea.huwabc-code'),controls=root.querySelector('.huwabc-selection'),source=root.querySelector('.huwabc-edit-source-panel'),pre=root.querySelector('.huwabc-source-editor pre'),mark=pre.querySelector('.huwabc-source-match,.huwabc-source-insertion'),rect=mark?.getClientRects()[0],a=area.getBoundingClientRect();
  return {same:controls===editorControls,under:controls.parentElement===source.parentElement&&source.nextElementSibling===controls,below:controls.getBoundingClientRect().top>=source.getBoundingClientRect().bottom-1,
   floating:root.querySelectorAll('.huwabc-inspector:not([hidden])').length,from:area.selectionStart,to:area.selectionEnd,token:area.value.slice(area.selectionStart,area.selectionEnd),scroll:area.scrollTop,pageY:scrollY,
   visible:!!rect&&rect.top>=Math.max(0,a.top)-1&&rect.bottom<=Math.min(innerHeight,a.bottom)+1&&rect.left>=a.left-1&&rect.right<=a.right+1,
   renders:editorProbe.renders,parses:editorProbe.parses};
 });}
 function stable(s){assert.equal(s.same,true);assert.equal(s.under,true);assert.equal(s.below,true);assert.equal(s.floating,0);assert.equal(s.renders,initial.renders,'Selection must not rerender ABC/SVG');assert.equal(s.parses,initial.parses,'Selection uses the existing parsed map');}
 // SVG staff lines can cross a notehead's centre. Use a painted, unobscured
 // part of the actual notehead so this remains an ordinary native pointer click.
 async function clickNote(index,voice){
  const note=editor.locator('.huwabc-page:not([hidden]) '+(voice===undefined?'':'.abcjs-v'+voice+' ')+'[data-huwabc-item^="note:"]').nth(index);await note.scrollIntoViewIfNeeded();
  const point=await note.evaluate(n=>{const r=n.getBoundingClientRect();for(const fy of [.25,.75,.4,.6])for(const fx of [.35,.5,.65]){const x=r.left+r.width*fx,y=r.top+r.height*fy;if(document.elementFromPoint(x,y)?.closest('[data-huwabc-item]')===n)return {x,y,id:n.dataset.huwabcItem};}return null;});
  assert.ok(point,'A real notehead is visible and receives pointer events');await page.mouse.click(point.x,point.y);
  await page.waitForFunction(()=>document.querySelector('.huwabc-source-match'));
  const s=await state();stable(s);assert.equal(s.visible,true,'The highlighted ABC token is visible inside the textarea and page');assert.ok(s.to>s.from&&s.token.trim());assert.equal(s.from,Number(point.id.split(':')[1]));return s;
 }
 const clicked=await clickNote(0);assert.ok(clicked.scroll>0,'Selecting a note also scrolls the long ABC textarea to its token');
 const otherVoice=await clickNote(0,8);assert.ok(otherVoice.from>clicked.from+1000,'A different instrument reveals its distant ABC source');
 const before=await state();
 await area.focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
 const after=await state();stable(after);assert.equal(after.pageY,before.pageY,'ABC caret navigation must not move the page to the note');assert.equal(after.visible,true);
 // Scrolling only synchronizes the colored background, without rebuilding it.
 const scrollPaint=await page.evaluate(()=>{
  const area=document.querySelector('.huwabc-edit-workshop textarea.huwabc-code'),pre=document.querySelector('.huwabc-source-editor pre'),first=pre.firstChild;
  for(let i=0;i<30;i++){area.scrollTop+=i%2?1:-1;area.dispatchEvent(new Event('scroll'));}
  return first===pre.firstChild;
 });assert.equal(scrollPaint,true);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:'test-results/printing/editor-selection.png',fullPage:false});
 console.log('Easy Money editor selection passed',JSON.stringify({initial,clicked,otherVoice,after,probe:await page.evaluate(()=>editorProbe)}));
}catch(error){if(page){await page.screenshot({path:'test-results/printing/editor-selection-failure.png',fullPage:false}).catch(()=>{});console.error((await page.locator('body').innerText()).slice(-1800));}throw error;}
finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
