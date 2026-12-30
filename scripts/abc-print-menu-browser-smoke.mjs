import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const base=path.resolve('.print-fixture');
const server=createServer(async(req,res)=>{try{const file=path.resolve(base,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(base+path.sep))throw Error('path');const data=await readFile(file);res.setHeader('Content-Type',file.endsWith('.html')?'text/html':/\.m?js$/.test(file)?'text/javascript':file.endsWith('.pdf')?'application/pdf':'application/octet-stream');res.end(data);}catch(e){res.statusCode=404;res.end('Not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
await mkdir('test-results/printing',{recursive:true});let page;
try{
 const context=await browser.newContext({viewport:{width:1024,height:768},hasTouch:true});
 await context.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());
 page=await context.newPage();page.setDefaultTimeout(45000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/wiki/bjarke/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.$tw&&$tw.rootWidget);
 await page.evaluate(origin=>{
  $tw.wiki.addTiddler({title:'$:/config/maans/repertoire/pdf-viewer',text:origin+'/wiki/birdland/pdf-viewer/'});
  window.printCalls=0;window.shareCalls=0;window.print=()=>{printCalls++;};
  Object.defineProperty(navigator,'share',{configurable:true,value:()=>{shareCalls++;return Promise.resolve();}});Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
 },origin);
 const title='I Left My Heart in San Francisco';
 async function mount(piece,role='abc',setlist){
  await page.evaluate(({piece,role,setlist})=>{
   if(window.printBook){printBook.disposeScore();printBook.host.parentElement.remove();}
   const Book=$tw.modules.execute('$:/plugins/huwiki/repertoire/book-widget.js')['huwiki-repertoire-book'];
   const attrs=setlist?{setlist:{type:'string',value:setlist}}:{piece:{type:'string',value:piece},role:{type:'string',value:role}};
   const root=document.createElement('div');root.id='print-test';document.body.appendChild(root);
   window.printBook=new Book({type:'huwiki-repertoire-book',attributes:attrs},{wiki:$tw.wiki,parentWidget:$tw.rootWidget,document});printBook.render(root,null);root.scrollIntoView();
  },{piece,role,setlist});return page.locator('#print-test .huwrep-book');
 }
 async function options(book){await book.locator('.huwabc-ensemble-toolbar').hover({position:{x:10,y:15}});const reveal=book.getByRole('button',{name:'Vis betjening',exact:true});if(await reveal.isVisible())await reveal.click();await book.locator('.huwabc-ensemble-options-button').click();}
 async function checkBars(dialog){
  const result=await dialog.locator('svg').evaluateAll(svgs=>svgs.flatMap(svg=>{
   const groups=[...svg.querySelectorAll('.abcjs-bar')];if(!groups.length)return [];
   const measures=groups.map(g=>Number(g.getAttribute('class').match(/abcjs-mm(\d+)/)[1])),last=Math.max(...measures);
   return [3,19,35,51].filter(m=>measures.includes(m)).map(m=>{
    const bars=groups.filter(g=>g.classList.contains('abcjs-mm'+m));const positions=bars.map(g=>[...g.querySelectorAll('path')].map(p=>p.getBBox().x));
    const widths=bars.map(g=>g.getBBox().x+g.getBBox().width);const staff=svg.querySelector('.abcjs-staff path'),edge=staff.getBBox().x+staff.getBBox().width;
    return {measure:m+1,voices:bars.length,strokes:positions.map(x=>x.length),spread:Math.max(...positions.map(x=>x.at(-1)))-Math.min(...positions.map(x=>x.at(-1))),gap:m===last?edge-Math.max(...widths):null};
   });
  }));
  for(const row of result){assert.ok(row.strokes.every(n=>n===2),JSON.stringify(row));assert.ok(row.spread<.05,JSON.stringify(row));if(row.gap!==null)assert.ok(Math.abs(row.gap)<1.5,JSON.stringify(row));}return result;
 }
 async function checkBarlineJoins(root,voices){
  const result=await root.locator('svg').evaluateAll((svgs,voices)=>{
   const rows=[];
   for(const svg of svgs){
    const staves=[...svg.querySelectorAll('.abcjs-staff')].map(staff=>staff.getBBox());
    const bars=[...svg.querySelectorAll('.abcjs-bar')].flatMap(group=>{const measure=Number(group.getAttribute('class').match(/abcjs-mm(\d+)/)[1]);return [...group.querySelectorAll('path')].map(path=>{const b=path.getBBox();return {x:b.x,y:b.y,width:b.width,height:b.height,measure};});});
    for(let i=0;i<staves.length-1;i++){
     const part=i%voices;if(part===voices-1)continue;
     const y=(staves[i].y+staves[i].height+staves[i+1].y)/2;
     // Inspect internal measure bars; the renderer draws system-edge lines separately.
     const lastMeasure=Math.max(...bars.filter(b=>b.y<=staves[i+1].y+staves[i+1].height&&b.y+b.height>=staves[i].y).map(b=>b.measure));
     const crossing=bars.filter(b=>b.measure<lastMeasure&&b.y+.5<y&&b.y+b.height-.5>y);
     const joined=crossing.length>0;
     const expected=voices===5||voices===17&&[0,1,2,3,5,6,7,9,10,11].includes(part);
     rows.push({part,joined,expected});
    }
   }
   return rows;
  },voices);
  for(const row of result)assert.equal(row.joined,row.expected,'Barline join: '+JSON.stringify(row));
 }
 async function checkPdfPixels(dialog){
  // Read the downloaded PDF's embedded page images, then inspect the pixels at
  // the expected staff-edge positions. A valid %PDF header alone is not enough.
  const result=await dialog.evaluate(async root=>{
   const link=[...root.querySelectorAll('a')].find(a=>a.download),bytes=new Uint8Array(await(await fetch(link.href)).arrayBuffer());
   const binary=new TextDecoder('latin1').decode(bytes),re=/\/Subtype \/Image[\s\S]*?\/Length (\d+) >>\nstream\n/g;let m;const images=[];
   while((m=re.exec(binary))){const start=m.index+m[0].length;images.push(bytes.slice(start,start+Number(m[1])));re.lastIndex=start+Number(m[1]);}
   const pages=[...root.querySelectorAll('.huwabc-page')],bad=[];let checked=0,bracketsChecked=0,joinsChecked=0;
   for(let i=0;i<pages.length;i++){
    const bitmap=await createImageBitmap(new Blob([images[i]],{type:'image/jpeg'}));const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);
    const body=pages[i].querySelector('.huwabc-page-body'),w=bitmap.width*parseFloat(body.style.width)/100,x=(bitmap.width-w)/2;let y=bitmap.width*parseFloat(body.style.marginTop||body.style.margin)/100;
    for(const svg of body.querySelectorAll('.huwabc-system-block svg')){
     const vb=svg.viewBox.baseVal,groups=[...svg.querySelectorAll('.abcjs-bar')];
     const last=Math.max(-1,...groups.map(g=>Number(g.getAttribute('class').match(/abcjs-mm(\d+)/)[1])));
     if([3,19,35,51].includes(last))for(const staff of svg.querySelectorAll('.abcjs-staff')){
      const lines=[...staff.querySelectorAll('path')];if(lines.length<2)continue;
      const a=lines[0].getBBox(),b=lines[1].getBBox(),px=x+(a.x+a.width-1-vb.x)*w/vb.width,py=y+((a.y+b.y)/2-vb.y)*w/vb.width;
      const data=ctx.getImageData(Math.round(px)-2,Math.round(py)-1,5,3).data;let dark=0;for(let p=0;p<data.length;p+=4)if(data[p]<215&&data[p+1]<215&&data[p+2]<215)dark++;
      checked++;if(!dark)bad.push({page:i+1,measure:last+1,x:px,y:py});
     }
     for(const bracket of svg.querySelectorAll('.abcjs-bracket')){
      const b=bracket.getBBox(),px=x+(b.x-vb.x)*w/vb.width,py=y+(b.y+b.height/2-vb.y)*w/vb.width;
      const data=ctx.getImageData(Math.floor(px),Math.round(py)-1,Math.max(1,Math.ceil(b.width*w/vb.width)),3).data;let dark=0;
      for(let p=0;p<data.length;p+=4)if(data[p]<215&&data[p+1]<215&&data[p+2]<215)dark++;
      bracketsChecked++;if(!dark)bad.push({page:i+1,kind:'group bracket',x:px,y:py});
     }
     const staves=[...svg.querySelectorAll('.abcjs-staff')].map(staff=>staff.getBBox());
     const barPaths=[...svg.querySelectorAll('.abcjs-bar')].flatMap(group=>{const measure=Number(group.getAttribute('class').match(/abcjs-mm(\d+)/)[1]);return [...group.querySelectorAll('path')].map(path=>{const b=path.getBBox();return {x:b.x,y:b.y,width:b.width,height:b.height,measure};});});
     for(let si=0;si<staves.length-1;si++){
      if(![0,1,2,3,5,6,7,9,10,11].includes(si%17))continue;
      const middle=(staves[si].y+staves[si].height+staves[si+1].y)/2;
      const lastMeasure=Math.max(...barPaths.filter(b=>b.y<=staves[si+1].y+staves[si+1].height&&b.y+b.height>=staves[si].y).map(b=>b.measure));
      const b=barPaths.find(b=>b.measure<lastMeasure&&b.y+.5<middle&&b.y+b.height-.5>middle);if(!b)throw Error('Missing wind section barline');
      const px=x+(b.x+b.width/2-vb.x)*w/vb.width,py=y+(middle-vb.y)*w/vb.width;
      const data=ctx.getImageData(Math.round(px)-2,Math.round(py)-1,5,3).data;let dark=0;
      for(let p=0;p<data.length;p+=4)if(data[p]<215&&data[p+1]<215&&data[p+2]<215)dark++;
      joinsChecked++;if(!dark)bad.push({page:i+1,kind:'joined barline',x:px,y:py});
     }
     y+=w*vb.height/vb.width;
    }bitmap.close();
   }
   return {header:new TextDecoder().decode(bytes.slice(0,5)),size:bytes.length,pages:images.length,checked,bracketsChecked,joinsChecked,bad};
  });
  assert.equal(result.header,'%PDF-');assert.ok(result.checked>0);assert.ok(result.bracketsChecked>0);assert.ok(result.joinsChecked>0);assert.deepEqual(result.bad,[]);console.log('Downloaded PDF pixel check',result);
 }
 let ordinaryPdf;
 async function preview(book,voices,mode,pixels=false){
  assert.equal(await book.locator('.huwrep-book-print-menu').count(),0,'No nested print menu');
  await book.getByRole('button',{name:'Udskriv',exact:true}).click();const dialog=page.locator('.huwabc-print-overlay');await dialog.waitFor();
  assert.equal(await dialog.locator('.huwabc-print-overlay').count(),0);
  if(mode){
   assert.match(await dialog.locator('.huwabc-print-header').textContent(),new RegExp(mode));
   const expected=voices===17?4:voices===5?1:0;
   for(const root of [book.locator('.bb-notes'),dialog]){
    await checkBarlineJoins(root,voices);
    const counts=await root.locator('svg').evaluateAll((svgs,voices)=>svgs.filter(svg=>svg.querySelector('.abcjs-staff')).map(svg=>({brackets:svg.querySelectorAll('.abcjs-bracket').length,systems:svg.querySelectorAll('.abcjs-staff').length/voices})),voices);
    assert.ok(counts.length);assert.ok(counts.every(n=>Number.isInteger(n.systems)&&n.systems>0&&n.brackets===expected*n.systems),'Group brackets: '+JSON.stringify(counts));
   }
  }
  if(voices){await dialog.locator('.huwabc-page svg').first().waitFor();const count=await dialog.locator('svg').evaluateAll(svgs=>new Set(svgs.flatMap(svg=>[...svg.querySelectorAll('[class]')].flatMap(e=>[...e.classList].filter(c=>/^abcjs-v\d+$/.test(c))))).size);assert.equal(count,voices);console.log('Bar geometry',await checkBars(dialog));}
  const save=dialog.getByRole('link',{name:'Gem PDF',exact:true});await save.waitFor({state:'visible'});
  assert.equal(await dialog.getByRole('button',{name:'Del…',exact:true}).isVisible(),false,'Desktop sharing is behind More options');
  const before=await page.evaluate(()=>printCalls);await dialog.getByRole('button',{name:'Udskriv',exact:true}).click();assert.equal(await page.evaluate(()=>printCalls),before+1);assert.equal(await page.evaluate(()=>shareCalls),0);
  if(pixels)await checkPdfPixels(dialog);
  const [download]=await Promise.all([page.waitForEvent('download'),save.click()]);const data=await readFile(await download.path());assert.equal(data.subarray(0,5).toString(),'%PDF-');
  if(!mode)ordinaryPdf=data;
  for(const width of [540,1024]){await page.setViewportSize({width,height:768});const clipped=await dialog.locator('.huwabc-print-actions').evaluate(n=>[...n.querySelectorAll('button,a,select,summary')].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>({label:e.textContent,rect:e.getBoundingClientRect()})).filter(x=>x.rect.left<0||x.rect.right>innerWidth||x.rect.top<0||x.rect.bottom>innerHeight).map(x=>x.label));assert.deepEqual(clipped,[]);}
  await dialog.getByRole('button',{name:'Luk',exact:true}).click();await dialog.waitFor({state:'detached'});
 }
 let book=await mount(title);await book.locator('.bb-notes svg').first().waitFor();await preview(book,17,'C-partitur',true);
 await book.locator('.huwrep-book-fullscreen-button').click();await page.locator('.huwrep-book-fullscreen').getByRole('button',{name:'Udskriv',exact:true}).click();await page.locator('.huwabc-print-overlay').getByRole('link',{name:'Gem PDF',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.fullscreenElement),null);await page.locator('.huwabc-print-overlay').getByRole('button',{name:'Luk',exact:true}).click();
 const revealDesk=book.getByRole('button',{name:'Vis betjening',exact:true});if(await revealDesk.isVisible())await revealDesk.click();await book.getByRole('button',{name:'Nodepult',exact:true}).click();
 const desk=page.locator('.huwabc-ensemble-desk');await desk.getByRole('button',{name:'Udskriv',exact:true}).click();await page.locator('.huwabc-print-overlay').getByRole('link',{name:'Gem PDF',exact:true}).waitFor();assert.equal(await page.locator('.huwabc-print-overlay').getByLabel('Indhold',{exact:true}).count(),1);await page.locator('.huwabc-print-overlay').getByRole('button',{name:'Luk',exact:true}).click();const revealBack=desk.getByRole('button',{name:'Vis betjening',exact:true});if(await revealBack.isVisible())await revealBack.click();await desk.getByRole('button',{name:'Tilbage',exact:true}).click();
 await options(book);await book.getByLabel('Takter pr. linje',{exact:true}).selectOption('8');await book.locator('.huwabc-ensemble-options-button').click();await preview(book,17,'C-partitur');
 await options(book);await book.getByLabel('Takter pr. linje',{exact:true}).selectOption('4');await book.locator('.huwabc-ensemble-options-button').click();
 await options(book);await book.getByLabel('Tonehøjde',{exact:true}).selectOption('written');await book.locator('.huwabc-ensemble-options-button').click();await preview(book,17,'Skrevne stemmer',true);
 await options(book);await book.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('saxes');await book.getByLabel('Rytmegruppe',{exact:true}).selectOption('off');await book.locator('.huwabc-ensemble-options-button').click();await preview(book,5,'Skrevne stemmer');
 await options(book);await book.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('TS1');await book.getByLabel('Tonehøjde',{exact:true}).selectOption('concert');await book.locator('.huwabc-ensemble-options-button').click();await preview(book,1,'C-partitur');
 await page.evaluate(()=>{$tw.wiki.addTiddler({title:'Print test ordinary ABC','repertoire-kind':'piece','abc-source':'X:1\nT:Print test\nM:4/4\nL:1/4\nK:C\nC D E F|G A B c|]',text:''});});
 book=await mount('Print test ordinary ABC');await book.locator('.huwabc-page svg').first().waitFor();assert.equal(await book.locator('.huwrep-edit-score').count(),1);assert.equal(await book.locator('.huwrep-note-settings').count(),1);assert.equal(await book.locator('.huwrep-print-score svg').count(),1);await preview(book,1);
 await writeFile(path.join(base,'original-print-test.pdf'),ordinaryPdf);
 await page.evaluate(origin=>{$tw.wiki.addTiddler({title:'Print test original PDF','repertoire-kind':'piece','repertoire-pdf':origin+'/original-print-test.pdf',text:''});},origin);
 book=await mount('Print test original PDF','pdf');assert.equal(await book.locator('.huwrep-edit-score').count(),0);assert.equal(await book.locator('.huwrep-note-settings').count(),0);assert.equal(await book.locator('.huwrep-save-pdf').count(),1);await book.getByRole('button',{name:'Udskriv',exact:true}).click();let dialog=page.locator('.huwabc-print-overlay');await dialog.getByRole('link',{name:'Gem PDF',exact:true}).waitFor();
 const [pdfDownload]=await Promise.all([page.waitForEvent('download'),dialog.getByRole('link',{name:'Gem PDF',exact:true}).click()]);assert.deepEqual(await readFile(await pdfDownload.path()),ordinaryPdf,'Original PDF bytes must be preserved');await dialog.getByRole('button',{name:'Luk',exact:true}).click();
 await page.evaluate(()=>{
  const model=$tw.modules.execute('$:/plugins/huwiki/repertoire/model.js');
  $tw.wiki.addTiddler({title:'Print test second ABC','repertoire-kind':'piece','abc-source':'X:1\nT:Second tune\nM:4/4\nL:1/4\nK:C\nG A B c|]',text:''});
  window.printOrchestraTitle=model.orchestra($tw.wiki,'Print test orchestra');
  const first=model.addItem($tw.wiki,printOrchestraTitle,'Print test ordinary ABC'),second=model.addItem($tw.wiki,printOrchestraTitle,'Print test second ABC');
  window.printSetTitle=model.createSetlist($tw.wiki,printOrchestraTitle,'Print test set');model.setEntries($tw.wiki,printSetTitle,[first.title]);
 });
 book=await mount(null,null,await page.evaluate(()=>printSetTitle));await book.locator('.huwabc-page svg').first().waitFor();await book.getByRole('button',{name:'Udskriv',exact:true}).click();dialog=page.locator('.huwabc-print-overlay');await dialog.getByLabel('Indhold',{exact:true}).selectOption('set');let publisher=page.locator('.huprint-overlay');await publisher.waitFor();assert.equal(await dialog.count(),0);await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor();
 await publisher.getByRole('button',{name:/Indstillinger/}).click();assert.equal(await publisher.getByLabel('Tonehøjde for hele sættet',{exact:true}).isVisible(),true);await publisher.getByLabel('Indhold',{exact:true}).selectOption(await page.evaluate(()=>'repertoire:'+encodeURIComponent(printOrchestraTitle)));publisher=page.locator('.huprint-overlay');await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor();assert.equal(await publisher.locator('.huprint-row').count(),3,'Whole repertoire includes both tunes plus its overview, even though the set contains one');
 await publisher.getByRole('button',{name:/Indstillinger/}).click();assert.equal(await publisher.getByLabel('Tonehøjde for hele repertoiret',{exact:true}).isVisible(),true);
 await publisher.getByLabel('Indhold',{exact:true}).selectOption('agreements');publisher=page.locator('.huprint-overlay');await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor();await publisher.getByLabel('Indhold',{exact:true}).selectOption('piece');await page.locator('.huwabc-print-overlay').waitFor();assert.equal(await publisher.count(),0);await page.locator('.huwabc-print-overlay').getByRole('button',{name:'Luk',exact:true}).click();

 // The previous single-part print survives closing its tune. Restore the full
 // orchestra before checking guitar/piano slash spacing and section barlines.
 book=await mount(title);
 await options(book);
 assert.equal(await book.getByLabel('Stemme eller gruppe',{exact:true}).inputValue(),'TS1');
 await book.getByLabel('Stemme eller gruppe',{exact:true}).selectOption('all');
 await book.getByLabel('Rytmegruppe',{exact:true}).selectOption('on');
 await book.locator('.huwabc-ensemble-options-button').click();

 // Print the real large scores through Publisher, not only the single-score dialog.
 // Inspect the exact SVG pages passed to PDF rasterization: every entire system
 // must fit inside the physical A4 body, including pages hidden in the reader.
 const realSet=await page.evaluate(()=>{
  const model=$tw.modules.execute('$:/plugins/huwiki/repertoire/model.js'),orch=model.orchestra($tw.wiki,'Print complete scores');
  for(const name of ['Alone Together','I Left My Heart in San Francisco'])model.addItem($tw.wiki,orch,name);
  const pdf=$tw.modules.execute('$:/plugins/huwiki/abc/print-export.js'),render=pdf.renderImages;
  window.publisherScoreChecks=[];window.publisherInkChecks=[];window.publisherSectionChecks=[];window.sectionModelChecks=[];window.publisherRhythmChecks=[];
  const engraving=$tw.modules.execute('$:/plugins/huwiki/abc/ensemble-layout.js'),finish=engraving.finish;
  engraving.finish=function(tune,...args){
   const result=finish.call(this,tune,...args);
   for(const group of tune.engraver&&tune.engraver.staffgroups||[]){
    // Inspect the exact engraving models used by Publisher in concert and
    // written pitch, at both four and eight bars per system.
    const all=group.voices.map(v=>{let time=0;return v.children.map(e=>{const r={e,time:Math.round(time*1e8)/1e8};time+=e.duration||0;return r;});});
    const ends=[...new Set([0,...all[0].filter(r=>r.e.abcelem.el_type==='bar').map(r=>r.time)])].sort((a,b)=>a-b);
    for(let i=1;i<ends.length;i++){
     const start=ends[i-1],end=ends[i],inside=all.map(v=>v.filter(r=>r.time>=start&&r.time<end&&r.e.duration>0));
     const row=inside.find(v=>v.length>=2&&v.every((r,j)=>r.e.abcelem.style==='rhythm'&&Math.abs(r.e.duration-v[0].e.duration)<1e-7&&Math.abs(r.time-start-j*v[0].e.duration)<1e-7)&&Math.abs(v.length*v[0].e.duration-(end-start))<1e-7);
     if(!row)continue;
     const closing=all.flat().filter(r=>r.time===end&&r.e.abcelem.el_type==='bar'),right=Math.max(...closing.map(r=>r.e.x)),step=row[0].e.duration,cell=row[1].e.x-row[0].e.x;
     let overflow=-Infinity,dotted=0,error=0,gridError=0;
     for(let j=2;j<row.length;j++)gridError=Math.max(gridError,Math.abs(row[j].e.x-row[j-1].e.x-cell));
     for(const v of inside)for(let j=0;j<v.length;j++){
      const r=v[j];if(r.e.abcelem.el_type!=='note')continue;
      overflow=Math.max(overflow,r.e.x+(r.e.w||0)+(r.e.minspacing||0)+6-right);
      const n=v[j+1],beat=(r.time-start)/step;
      if(n&&Math.abs(beat-Math.round(beat))<1e-6&&Math.abs(r.e.duration/step-.75)<1e-6&&Math.abs(n.time-r.time-r.e.duration)<1e-6){dotted++;error=Math.max(error,Math.abs((n.e.x-r.e.x)/cell-.56));}
     }
     publisherRhythmChecks.push({overflow,dotted,error,gridError});
    }
    const rows=group.voices.map((v,voice)=>{let time=0;const bars=[];for(const b of v.children){
     if(b.abcelem.el_type==='bar'&&b.children.filter(c=>c.type==='bar').length===2)bars.push({voice,time,x:b.x,type:b.abcelem.type,barNumber:b.abcelem.barNumber,strokes:b.children.filter(c=>c.type==='bar').map(c=>({x:c.x,dx:c.dx}))});
     if(b.abcelem.el_type==='note')time+=Number(b.duration)||0;
    }return bars;});
    if(rows.length===17&&rows.some(row=>row.some(b=>b.time>0&&b.time<8)))sectionModelChecks.push(rows);
   }return result;
  };
  pdf.renderImages=async function(pages,g,...args){
   const measure=document.createElement('div');measure.style.cssText='position:absolute;left:-20000px;top:0;width:900px;visibility:hidden';document.body.appendChild(measure);
   pages.forEach(p=>{p.hidden=false;measure.appendChild(p);});
   const ink=[...measure.querySelectorAll('.huwabc-system-block svg')].filter(s=>s.querySelector('.abcjs-staff')).map(s=>{const b=s.getBBox(),v=s.viewBox.baseVal;return {left:b.x-v.x,right:v.x+v.width-b.x-b.width,top:b.y-v.y,bottom:v.y+v.height-b.y-b.height};});
   publisherInkChecks.push(ink);
   const boundary=[...measure.querySelectorAll('svg')].find(s=>s.querySelector('.abcjs-bar.abcjs-mm35')&&s.querySelector('.abcjs-chord.abcjs-v14.abcjs-mm36'));
   if(boundary){
    const edges=[...boundary.querySelectorAll('.abcjs-bar.abcjs-mm35')].map(e=>Math.max(...[...e.querySelectorAll('path')].map(p=>p.getBBox()).filter(b=>b.height>4&&b.width<4).map(b=>b.x+b.width)));
    const rows=[13,14].map(v=>{
     const annotations=[...boundary.querySelectorAll('.abcjs-annotation.abcjs-v'+v)].filter(e=>e.textContent.includes('Tenor solo'));
     const chords=[...boundary.querySelectorAll('.abcjs-chord.abcjs-v'+v+'.abcjs-mm36')];
     // Glyph tops vary with their letters and font hinting; rows align at the
     // rendered text baseline, including any SVG transforms.
     const baselines=chords.map(e=>{const text=e.matches('text')?e:e.querySelector('text');return text.getStartPositionOfChar(0).matrixTransform(text.getCTM()).y;});
     return {annotations:annotations.map(e=>{const b=e.getBBox();return b.y+b.height;}),chords:chords.map(e=>e.getBBox().y),baselines};
    });
    const tenorChords=boundary.querySelectorAll('.abcjs-chord.abcjs-v2.abcjs-mm36').length;
    const tenorPaths=boundary.querySelectorAll('.abcjs-note.abcjs-v2.abcjs-mm36 path').length;
    publisherSectionChecks.push({edges,spread:Math.max(...edges)-Math.min(...edges),rows,tenorChords,tenorPaths});
   }

   pages.forEach(p=>p.remove());measure.remove();
   const checks=pages.map((p,i)=>{
    const body=p.querySelector('.huwabc-page-body'),svgs=[...body.querySelectorAll('.huwabc-system-block svg')],width=g.width*(parseFloat(body.style.width)||100)/100;
    const used=svgs.reduce((sum,s)=>sum+width*s.viewBox.baseVal.height/s.viewBox.baseVal.width,0);
    return {page:i+1,used,available:g.height-2*g.margin,systems:svgs.filter(s=>s.querySelector('.abcjs-staff')).length,keySigns:svgs.reduce((n,s)=>n+s.querySelectorAll('.abcjs-key-signature').length,0),bars:svgs.filter(s=>s.querySelector('.abcjs-staff')).map(s=>new Set([...s.querySelectorAll('.abcjs-bar')].map(e=>e.getAttribute('class').match(/abcjs-mm(\d+)/)?.[1]).filter(x=>x!==undefined)).size)};
   });publisherScoreChecks.push(checks);return render.call(this,pages,g,...args);
  };
  return orch;
 });
 book=await mount(null,null,realSet);await book.locator('.huwabc-page svg').first().waitFor();
 await book.getByRole('button',{name:'Udskriv',exact:true}).click();
 await page.locator('.huwabc-print-overlay').getByRole('link',{name:'Gem PDF',exact:true}).waitFor();
 await page.evaluate(()=>{publisherScoreChecks=[];});
 await page.locator('.huwabc-print-overlay').getByLabel('Indhold',{exact:true}).selectOption('repertoire:'+encodeURIComponent(realSet));
 publisher=page.locator('.huprint-overlay');await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor({timeout:120000});
 const scoreChecks=await page.evaluate(()=>publisherScoreChecks);
 assert.equal(scoreChecks.length,2,'Both real scores included in whole-repertoire PDF');
 assert.equal(scoreChecks[1].reduce((n,p)=>n+p.keySigns,0),0,'C score has no Bb/Eb written key signatures');
 assert.deepEqual((await page.evaluate(()=>publisherInkChecks)).flat().filter(b=>Object.values(b).some(n=>!Number.isFinite(n)||n<-.1)),[],'Every engraved note, barline and label fits inside its rasterized SVG');
 const sfBars=scoreChecks[1].flatMap(p=>p.bars);
 console.log('Concert score bars per system',sfBars);
 assert.deepEqual(sfBars,[8,8,8,8,8,8,8,8,4],'Chosen eight bars per line are honored, including rehearsal marks');
 assert.ok(scoreChecks.every(chapter=>chapter.length>5),'All large-score pages included');
 assert.deepEqual(scoreChecks.flat().filter(p=>!Number.isFinite(p.used)||p.used>p.available+.5),[],'No staff system clipped by physical A4');
 const pdfCheck=await publisher.getByRole('link',{name:'Gem PDF',exact:true}).evaluate(async a=>{const b=await(await fetch(a.href)).arrayBuffer();return {size:b.byteLength,header:new TextDecoder().decode(b.slice(0,5))};});
 assert.equal(pdfCheck.header,'%PDF-');assert.ok(pdfCheck.size>100000);
 console.log('Whole repertoire A4 geometry',scoreChecks.map(p=>({pages:p.length,systems:p.reduce((n,x)=>n+x.systems,0),maxUsed:Math.max(...p.map(x=>x.used))})));
 // Opening settings from the bottom must expose the controls below the pinned bar.
 await publisher.evaluate(n=>{n.scrollTop=n.scrollHeight;});
 await publisher.getByRole('button',{name:/Indstillinger/}).click();
 const settings=publisher.locator('.huprint-settings');
 const bounds=await settings.boundingBox();assert.ok(bounds.y>=0&&bounds.y<700,'Settings visible when preview is scrolled');
 const sfLine=publisher.getByLabel('Takter pr. linje · I Left My Heart in San Francisco',{exact:true});
 const sfPage=publisher.getByLabel('Takter pr. side · I Left My Heart in San Francisco',{exact:true});
 assert.equal(await sfLine.inputValue(),'8');assert.equal(await sfPage.inputValue(),'8');
 const beforeFields=await page.evaluate(()=>({sf:$tw.wiki.getTiddler('I Left My Heart in San Francisco').fields['abc-bars-per-line'],alone:$tw.wiki.getTiddler('Alone Together').fields['abc-print-bars-per-line']}));
 await sfLine.selectOption('4');
 await sfPage.selectOption('4');
 assert.deepEqual(await page.evaluate(()=>({sf:$tw.wiki.getTiddler('I Left My Heart in San Francisco').fields['abc-bars-per-line'],alone:$tw.wiki.getTiddler('Alone Together').fields['abc-print-bars-per-line']})),beforeFields,'Print preferences leave the screen and other song unchanged');
 await sfLine.selectOption('8');await sfPage.selectOption('8');
 await publisher.locator('.huprint-status').click();
 assert.equal(await settings.isVisible(),false,'Outside click closes settings');
 await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor({timeout:120000});
 await publisher.getByRole('button',{name:/Indstillinger/}).click();
 await page.evaluate(()=>{publisherScoreChecks=[];});
 await publisher.getByLabel('Tonehøjde for hele repertoiret',{exact:true}).selectOption('written');
 publisher=page.locator('.huprint-overlay');
 await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor({timeout:120000});
 const writtenChecks=await page.evaluate(()=>publisherScoreChecks);
 assert.equal(writtenChecks.length,2);
 assert.ok(writtenChecks[1].reduce((n,p)=>n+p.keySigns,0)>0,'Written score restores the instruments’ own key signatures');
 const rhythm=await page.evaluate(()=>publisherRhythmChecks);
 assert.ok(rhythm.length>100,'Real-score measures with complete slash rows were checked');
 assert.ok(rhythm.reduce((n,r)=>n+r.dotted,0)>0,'Real dotted eighth/sixteenth pairs were checked');
 assert.deepEqual(rhythm.filter(r=>r.overflow>.1||r.error>.001||r.gridError>.001),[],'Optical subdivisions, equal beat spacing and final glyph clearance in all print modes');
 console.log('Optical rhythm geometry',{measures:rhythm.length,dottedPairs:rhythm.reduce((n,r)=>n+r.dotted,0),maxOverflow:Math.max(...rhythm.map(r=>r.overflow))});

 const sections=await page.evaluate(()=>publisherSectionChecks);
 console.log('Section C engraving',JSON.stringify(sections));console.log('Section C models',JSON.stringify(await page.evaluate(()=>sectionModelChecks.slice(-2))));
 assert.ok(sections.length>=2,'Concert and written section C inspected');
 for(const section of sections){
  assert.ok(section.spread<.05,'All double bar strokes before C align across the complete score');
  for(const row of section.rows){
   assert.ok(row.annotations.length&&row.chords.length,'Tenor solo and chord row present in guitar and piano');
   assert.ok(Math.max(...row.annotations)<Math.min(...row.chords),'Solo instruction stays above the chords');
   assert.ok(row.baselines.every(Number.isFinite)&&Math.max(...row.baselines)-Math.min(...row.baselines)<.1,'C and F9 share one chord baseline');
  }
  assert.ok(section.tenorChords>=2,'Tenor retains the solo chord symbols');
  assert.equal(section.tenorPaths,0,'Tenor solo has chord symbols without rhythmic slash noteheads');
 }

 await publisher.getByRole('button',{name:'Luk',exact:true}).click();

 // Dispose the explicitly mounted fixture before checking native story readers.
 await page.evaluate(()=>{if(window.printBook){const root=printBook.host.parentElement;printBook.onDestroy();root.remove();window.printBook=null;}});
 // Existing and newly imported multi-part scores use the exact same shell.
 await page.evaluate(()=>{$tw.wiki.addTiddler({title:'New shared score','music-template':'off','abc-source':'X:1\nT:New shared score\nM:4/4\nL:1/4\nV:A name="A"\nV:B name="B"\nK:C\n[V:A] C4|\n[V:B] E4|',text:'<$huwiki-abc/>'});});
 const surfaceSignatures=[];
 for(const title of ['I Left My Heart in San Francisco','Alone Together','New shared score']){
  await page.evaluate(title=>{$tw.wiki.addTiddler({title:'$:/StoryList',list:[title]});},title);
  const surface=page.locator('.huwrep-book').filter({has:page.locator('.huwabc-score[data-huwabc-title="'+title+'"]')});
  await page.waitForFunction(title=>[...document.querySelectorAll('.huwrep-book')].filter(n=>n.querySelector('.huwabc-score[data-huwabc-title="'+title+'"]')).length===1,title);
  await surface.locator('svg:has(.abcjs-staff)').first().waitFor();
  console.log('Shared partiture surface',title);
  assert.equal(await surface.count(),1,'One shared score surface');
  assert.equal(await surface.locator('.huwrep-book').count(),0,'The shared reader never nests itself');
  assert.equal(await surface.evaluate(n=>{const p=n.parentElement;return p.classList.contains('huw-music-media-abc')?[...p.children].filter(x=>x.classList.contains('huw-music-section-label')&&getComputedStyle(x).display!=='none').length:0;}),0,'Legacy music templates add no second score heading');
  surfaceSignatures.push(await surface.locator('.huwrep-book-header').evaluate(n=>[...n.querySelectorAll(':scope>button,:scope>details>summary')].map(e=>[e.tagName,e.className,e.getAttribute('aria-label')])));
  await surface.locator('.huwrep-session-settings>summary').click();
  assert.equal(await surface.locator('.huwrep-save-pdf').isVisible(),true,'Same outer menu');
  await surface.locator('.huwrep-session-settings>summary').click();
  const toolbar=surface.locator('.huwabc-ensemble-toolbar');
  await surface.locator('.huwabc-ensemble-controls.bb-controls-hidden').waitFor({state:'attached'});
  await surface.getByRole('button',{name:'Vis betjening',exact:true}).click();
  assert.equal(await surface.locator('.huwabc-ensemble-options-button').isVisible(),true,'Click reveals the shared tools');
  await page.mouse.move(0,0);
  await surface.locator('.huwabc-ensemble-controls.bb-controls-hidden').waitFor({state:'attached'});
  await toolbar.hover({position:{x:10,y:15}});
  assert.equal(await surface.locator('.huwabc-ensemble-controls').getAttribute('aria-hidden'),null,'Mouse reveals the same tools');
 }
 for(const signature of surfaceSignatures.slice(1))assert.deepEqual(signature,surfaceSignatures[0],'Existing and newly imported partitures use the same header actions');
 await page.evaluate(()=>{$tw.wiki.setText('Alone Together','abc-print-note-scale',undefined,'100');$tw.wiki.addTiddler({title:'$:/StoryList',list:['Alone Together']});});
 const direct=page.locator('.huwrep-book').filter({has:page.locator('.huwabc-score[data-huwabc-title="Alone Together"]')});
 await direct.locator('.huwabc-page svg').first().waitFor();
 const directPrint=direct.locator('.huwrep-print-score');
 for(const width of [540,1180]){
  await page.setViewportSize({width,height:850});
  assert.equal(await directPrint.isVisible(),true);assert.equal(await directPrint.isEnabled(),true);
  assert.equal(await directPrint.locator('svg').count(),1,'Same printer icon in the shared header');
 }
 await directPrint.click();dialog=page.locator('.huwabc-print-overlay');await dialog.getByRole('link',{name:'Gem PDF',exact:true}).waitFor();
 assert.equal(await dialog.getByRole('button',{name:'Udskriv',exact:true}).innerText(),'','Print preview uses only the printer icon');
 assert.equal(await dialog.getByRole('button',{name:'Udskriv',exact:true}).locator('svg').count(),1);
 async function notationSize(){
  return page.locator('.huwabc-print-overlay').evaluate(root=>{
   const svg=[...root.querySelectorAll('svg')].find(s=>s.querySelector('.abcjs-staff'));
   const box=selector=>svg.querySelector(selector).getBoundingClientRect();
   return {note:box('.abcjs-note').height,label:box('.abcjs-voice-name').height,staff:box('.abcjs-staff').width,body:root.querySelector('.huwabc-page-body').getBoundingClientRect().width};
  });
 }
 const normalSize=await notationSize();await dialog.locator('.huwabc-print-more > summary').click();await dialog.getByLabel('Nodestørrelse',{exact:true}).selectOption('75');
 dialog=page.locator('.huwabc-print-overlay');await dialog.getByRole('link',{name:'Gem PDF',exact:true}).waitFor();
 assert.equal(await dialog.getByLabel('Nodestørrelse',{exact:true}).inputValue(),'75');
 const smallSize=await notationSize();
 assert.ok(smallSize.note<normalSize.note*.9,'Actual note glyphs shrink relative to the system');
 assert.ok(smallSize.label<normalSize.label*.9,'Instrument names shrink with the notation');
 assert.ok(Math.abs(smallSize.body-normalSize.body)<1,'Paper content keeps its width');
 assert.ok(smallSize.staff>normalSize.staff*.95,'Staff lines still fill the available system width');
 console.log('Print notation proportions',{normalSize,smallSize});
 await dialog.getByLabel('Indhold',{exact:true}).selectOption('repertoire:'+encodeURIComponent(realSet));
 publisher=page.locator('.huprint-overlay');await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor({timeout:120000});
 assert.equal(await publisher.locator('.huprint-row').count(),3,'Direct score can print the whole repertoire');
 await publisher.getByRole('button',{name:/Indstillinger/}).click();
 assert.equal(await publisher.getByLabel('Nodestørrelse · Alone Together',{exact:true}).inputValue(),'75','Shared notation size is available for each tune in the whole-repertoire PDF');
 await publisher.getByLabel('Nodestørrelse · Alone Together',{exact:true}).selectOption('85');
 await publisher.getByRole('link',{name:'Gem PDF',exact:true}).waitFor({timeout:120000});
 await publisher.getByRole('button',{name:'Luk',exact:true}).click();

 // The native standalone tiddler also has a direct print command.
 await page.evaluate(()=>{$tw.wiki.addTiddler({title:'Print standalone','music-template':'off','abc-source':'X:1\nK:C\nC D E F|]',text:'<$huwiki-abc/>'});$tw.wiki.addTiddler({title:'$:/StoryList',list:['Print standalone']});});
 const standalone=page.locator('.huwabc-standalone[data-huwabc-title="Print standalone"]');await standalone.locator('.huwabc-page svg').waitFor();
 const print=async()=>{const button=standalone.getByRole('button',{name:'Udskriv',exact:true});if(!await button.isVisible())await standalone.getByRole('button',{name:'Vis afspilning og nodeværktøjer'}).click();await button.click();};await print();await page.locator('.huwabc-print-overlay').getByRole('link',{name:'Gem PDF',exact:true}).waitFor();await page.locator('.huwabc-print-overlay').getByRole('button',{name:'Luk',exact:true}).click();
 // A touch Mac user agent is how iPadOS often identifies itself.
 await page.evaluate(()=>{Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)'});Object.defineProperty(navigator,'maxTouchPoints',{configurable:true,value:5});});
 await print();dialog=page.locator('.huwabc-print-overlay');await dialog.getByRole('button',{name:'Del…',exact:true}).waitFor();assert.equal(await dialog.getByRole('button',{name:'Udskriv',exact:true}).count(),0);assert.equal(await dialog.getByRole('link',{name:'Gem PDF',exact:true}).isVisible(),false);await dialog.getByRole('button',{name:'Del…',exact:true}).click();assert.equal(await page.evaluate(()=>shareCalls),1);await dialog.getByRole('button',{name:'Luk',exact:true}).click();
 assert.deepEqual(errors,[]);console.log('Print workflow: desktop, iPad, original PDF, scopes and score geometry passed');
 await context.close();
}catch(error){if(page){await page.screenshot({path:'test-results/printing/failure.png',fullPage:true});console.log((await page.locator('body').innerText()).slice(0,4000));}throw error;}
finally{await browser.close();await new Promise(r=>server.close(r));}

