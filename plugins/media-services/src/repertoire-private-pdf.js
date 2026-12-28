/*\
title: $:/plugins/huwiki/media-services/repertoire-private-pdf.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
const range=require('$:/plugins/huwiki/media-services/pdf-range.js');
const prefix='tiddlydock-media:';
// Source routing is explicit. No arbitrary URL, file ID, token or fallback
// to the legacy iframe when a private source cannot be authorized.
function resolveReference(wiki,source){
 if(typeof source!=='string'||!/^tiddlydock-media:[A-Za-z0-9_-]{10,200}$/.test(source)||!wiki||typeof wiki.filterTiddlers!=='function')throw Error('Invalid private PDF source');
 const titles=wiki.filterTiddlers('[field:_canonical_uri['+source+']]');
 let match=null;
 for(const title of titles){
  const t=wiki.getTiddler(title),fields=t&&t.fields;
  if(!fields||fields.type!=='application/pdf')throw Error('Invalid private PDF tiddler');
  const ref=refs.fromTiddler(fields);
  if(ref.mime!=='application/pdf'||refs.uri(ref)!==source)throw Error('Invalid private PDF reference');
  if(match&&JSON.stringify(match)!==JSON.stringify(ref))throw Error('Conflicting private PDF revisions');
  match=ref;
 }
 if(!match)throw Error('Private PDF reference missing from wiki');
 return match;
}
function mount(host,options){
 options=options||{};
 const doc=host.ownerDocument,win=doc.defaultView;
 let closed=false,failed=false,ready=false,firstReady=false,pdf=null,handle=null,reader=null,page=1,count=0,spread=options.spread===1?1:2,generation=0;
 const jobs=new Set(),frame=doc.createElement('div'),status=doc.createElement('p');
 frame.className='huwrep-book-pdf-frame huwrep-embedded-pdf huwrep-private-pdf';
 frame.setAttribute('role','group');frame.setAttribute('aria-label',options.title||'PDF');
 status.className='huwrep-muted huwrep-book-pdf-status';status.setAttribute('role','status');
 const english=!!(options.wiki&&options.wiki.getTiddlerText&&String(options.wiki.getTiddlerText('$:/language','')).includes('/en'));
 const tr=(da,en)=>english?en:da;
 status.textContent=tr('PDF-noderne indlæses …','Loading PDF …');
 host.appendChild(frame);host.appendChild(status);
 function cancelJobs(){for(const job of jobs){try{job.cancel();}catch(_){}}jobs.clear();}
 function clearFrame(){
  for(const canvas of Array.from(frame.querySelectorAll('canvas'))){canvas.width=0;canvas.height=0;}
  while(frame.firstChild)frame.removeChild(frame.firstChild);
 }
 function closeReader(){if(reader&&typeof reader.close==='function')try{reader.close();}catch(_){}}
 function notify(){if(!closed&&options.onState)options.onState(api.info());}
 function fail(){
  if(closed||failed)return;
  failed=true;ready=false;generation++;cancelJobs();clearFrame();
  if(handle)handle.close();else closeReader();
  status.hidden=false;status.textContent=tr('Den private PDF kunne ikke læses. Kontrollér adgangen, og åbn dokumentet igen.','Private PDF could not be read. Check access and reopen the document.');
  status.classList.add('huwrep-error');notify();
 }
 function draw(){
  if(closed||failed||!pdf)return;
  const token=++generation;cancelJobs();clearFrame();
  const shown=Math.min(spread,count-page+1),start=page;
  frame.style.setProperty('--huwrep-pdf-columns',String(shown));
  status.hidden=false;status.textContent=tr('PDF-noderne indlæses …','Loading PDF …');
  // Draw only the selected spread, with bounded raster dimensions. The
  // host's range reader and PDF.js may separately cache document data.
  Promise.resolve().then(async()=>{
   for(let p=start;p<start+shown;p++){
    if(closed||failed||token!==generation)return;
    const item=await handle.guard(pdf.getPage(p));
    if(closed||failed||token!==generation)return;
    const base=item.getViewport({scale:1}),target=Math.max(160,(frame.clientWidth||host.clientWidth||800)/shown);
    if(!Number.isFinite(base.width)||!Number.isFinite(base.height)||base.width<=0||base.height<=0)throw Error('Invalid PDF page dimensions');
    const scale=Math.min(2,target*Math.min(2,win.devicePixelRatio||1)/base.width,Math.sqrt(2000000/(base.width*base.height)),4096/base.width,4096/base.height);
    const viewport=item.getViewport({scale}),figure=doc.createElement('figure'),canvas=doc.createElement('canvas');
    figure.className='huwrep-embedded-pdf-page';figure.setAttribute('data-pdf-page',String(p));
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',(options.title||'PDF')+' · '+tr('side ','page ')+p);
    canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));
    canvas.style.width='100%';canvas.style.height='auto';
    figure.appendChild(canvas);frame.appendChild(figure);
    const job=item.render({canvas,viewport});jobs.add(job);
    try{await handle.guard(job.promise);}finally{jobs.delete(job);}
   }
   if(closed||failed||token!==generation)return;
   status.hidden=true;notify();
   if(!firstReady){firstReady=true;if(options.onReady)options.onReady(api.info());}
  }).catch(()=>{if(!closed&&!failed&&token===generation)fail();});
 }
 function go(index){
  if(closed||failed||!ready)return false;
  page=Math.max(1,Math.min(count,Math.floor(Number(index)||0)+1));draw();return true;
 }
 function turn(direction){
  if(closed||failed||!ready)return false;
  if(direction>0&&page+spread>count||direction<0&&page===1){if(options.onBoundary)options.onBoundary(direction);return false;}
  return go(Math.max(0,page-1+direction*spread));
 }
 let swipe=null;
 const down=e=>{swipe=e.pointerType==='touch'&&e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;};
 const up=e=>{const s=swipe;swipe=null;if(s&&s.id===e.pointerId){const dx=e.clientX-s.x,dy=e.clientY-s.y;if(Math.abs(dx)>=65&&Math.abs(dy)<Math.abs(dx)*.65)turn(dx<0?1:-1);}};
 const cancel=()=>{swipe=null;};
 frame.addEventListener('pointerdown',down,{passive:true});frame.addEventListener('pointerup',up,{passive:true});frame.addEventListener('pointercancel',cancel,{passive:true});
 const api={element:frame,info:()=>({page,count,shown:ready?Math.min(spread,count-page+1):0,mode:spread===2?'spread':'single',ready,external:false}),go,next:()=>turn(1),previous:()=>turn(-1),
  setFullscreen(active){frame.classList.toggle('huwrep-embedded-pdf-fullscreen',!!active);},
  setSpread(value){value=Number(value)===1?1:2;if(value!==spread){spread=value;if(ready)draw();}},
  destroy(){if(closed)return;closed=true;generation++;cancelJobs();if(handle)handle.close();else closeReader();clearFrame();frame.removeEventListener('pointerdown',down);frame.removeEventListener('pointerup',up);frame.removeEventListener('pointercancel',cancel);frame.remove();status.remove();}
 };
 // Explicit experimental provider only. Do not fetch a PDF URL, use an
 // untrusted global, or load a CDN. Production wiring must supply the pinned
 // PDF.js loader and authorized reader, and opt into this router.
 Promise.resolve().then(async()=>{
  const ref=resolveReference(options.wiki,options.source),provider=options.privatePdfProvider;
  if(!provider||typeof provider.openReader!=='function'||typeof provider.loadPdfjs!=='function')throw Error('Private PDF provider unavailable');
  reader=await provider.openReader(ref);
  if(closed){closeReader();return;}
  if(!reader||!reader.reference||JSON.stringify(refs.validate(reader.reference))!==JSON.stringify(ref))throw Error('Private reader identity mismatch');
  const pdfjs=await provider.loadPdfjs();
  if(closed)return;
  handle=range.open({pdfjs,reader,reference:ref,onError:fail});
  pdf=await handle.ready;
  if(closed||failed)return;
  if(!Number.isInteger(pdf.numPages)||pdf.numPages<1)throw Error('No PDF pages');
  count=pdf.numPages;ready=true;draw();
 }).catch(fail);
 return api;
}
// Staged integration seam for Repertoire's existing pdf-score mount. HTTP,
// Drive previews and embedded PDFs are delegated verbatim to the old mount.
function route(host,options,legacyMount){
 if(String(options&&options.source||'').startsWith(prefix))return mount(host,options);
 return legacyMount(host,options);
}
exports.resolveReference=resolveReference;exports.mount=mount;exports.route=route;
})();
