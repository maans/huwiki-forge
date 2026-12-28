/*\
title: $:/plugins/huwiki/media-services/private-media-view.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Private image, audio and video view plus a small lightbox. Everything lives
// outside the wiki store: object URLs exist only while the view is open.
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
const MiB=1024*1024,STEP=4*MiB;
// The whole file is held in memory while shown, so this is a memory limit for
// the viewer, not a storage limit. Longer video needs a streaming path.
const MAX_VIEW=128*MiB;
// Decoded audio is much larger than the file; skip the waveform above this.
const MAX_WAVEFORM=24*MiB;
const VIEWABLE=/^(?:image|audio|video)\//;
function language(wiki){
 const english=!!(wiki&&wiki.getTiddlerText&&String(wiki.getTiddlerText('$:/language','')).includes('/en'));
 return (da,en)=>english?en:da;
}
function resolve(wiki,title){
 const t=wiki&&wiki.getTiddler(title);
 if(!t)throw Error('Media tiddler missing');
 const ref=refs.fromTiddler(t.fields);
 if(ref.mime!==t.fields.type)throw Error('Media type mismatch');
 return ref;
}
function amount(n,tr){return n<MiB?Math.ceil(n/1024)+' KB':(n/MiB).toFixed(1).replace('.',tr(',','.'))+' MB';}
async function readAll(reader,ref,{signal,onProgress}){
 const parts=[],step=Math.max(1,Math.min(16*MiB,reader.maxRead||STEP));
 for(let p=0;p<ref.size;){
  const n=Math.min(step,ref.size-p),bytes=await reader.read(p,n,{signal});
  if(signal.aborted)throw Error('Media read cancelled');
  if(!ArrayBuffer.isView(bytes)||bytes.byteLength!==n)throw Error('Media length mismatch');
  parts.push(bytes);p+=n;onProgress(p,ref.size);
 }
 const blob=new Blob(parts,{type:ref.mime});
 // Independent end-to-end check of the assembled file where the browser has it.
 if(globalThis.crypto&&crypto.subtle){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
  if(signal.aborted)throw Error('Media read cancelled');
  if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==ref.revision)throw Error('Media checksum mismatch');
 }
 return blob;
}
// Shared loader: one download per file version, a few files at a time, and a
// bounded memory cache for this page only. A file that this page has already shown
// is shown again at once; access is checked with the server again after ten minutes.
function createStore({bridge,maxBytes=192*MiB,parallel=3,trustMs=600000,now=Date.now}={}){
 const cache=new Map(),checked=new Map(),locks=new Map(),waiting=[];let used=0,running=0;
 const slot=async()=>{if(running>=parallel)await new Promise(ok=>waiting.push(ok));running++;};
 const free=()=>{running--;const next=waiting.shift();if(next)next();};
 function keep(key,blob){
  if(blob.size>maxBytes||cache.has(key))return;
  while(used+blob.size>maxBytes){const old=cache.keys().next().value;used-=cache.get(old).size;cache.delete(old);checked.delete(old);}
  cache.set(key,blob);checked.set(key,now());used+=blob.size;
 }
 async function load(reference,{signal,onProgress=()=>{}}){
  const ref=refs.validate(reference),key=ref.id+':'+ref.revision,before=locks.get(key);
  const ready=()=>{
   const blob=cache.get(key);
   if(!blob||!(now()-checked.get(key)<trustMs))return null;
   cache.delete(key);cache.set(key,blob);return blob;
  };
  const here=ready();if(here){if(signal.aborted)throw Error('Media read cancelled');return here;}
  let unlock;const mine=new Promise(ok=>{unlock=ok;});
  locks.set(key,mine);
  try{
   if(before){await before;const here=ready();if(here){if(signal.aborted)throw Error('Media read cancelled');return here;}}
   await slot();
   let reader=null;
   try{
    if(signal.aborted)throw Error('Media read cancelled');
    reader=await bridge.openRangeReader(ref);
    if(signal.aborted)throw Error('Media read cancelled');
    const known=cache.get(key);
    if(known){cache.delete(key);cache.set(key,known);checked.set(key,now());return known;}
    const blob=await readAll(reader,ref,{signal,onProgress});
    keep(key,blob);return blob;
   }finally{if(reader)reader.close();free();}
  }finally{unlock();if(locks.get(key)===mine)locks.delete(key);}
 }
 return Object.freeze({load,clear(){cache.clear();checked.clear();used=0;},info:()=>({files:cache.size,bytes:used})});
}
function mount(host,{wiki,title,bridge,store,computePeaks,onReady}={}){
 const doc=host.ownerDocument,tr=language(wiki),controller=new AbortController(),signal=controller.signal;
 const box=doc.createElement('div'),status=doc.createElement('p');
 box.className='forge-media-view';status.className='forge-media-status';status.setAttribute('role','status');
 status.textContent=tr('Henter …','Loading …');
 host.append(box,status);
 const source=store||createStore({bridge,maxBytes:0});
 let url=null,media=null,closed=false;
 function destroy(){
  if(closed)return;
  closed=true;controller.abort();
  if(media&&media.pause){media.pause();media.removeAttribute('src');media.load();}
  if(url)URL.revokeObjectURL(url);
  box.remove();status.remove();
 }
 function fail(text){if(!closed){status.hidden=false;status.textContent=text;status.classList.add('forge-media-error');}}
 function drawWaveform(peaks){
  const canvas=doc.createElement('canvas');
  canvas.className='forge-media-waveform';canvas.width=1000;canvas.height=120;
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',tr('Bølgeform. Klik for at springe i lyden.','Waveform. Click to seek.'));
  box.append(canvas);
  const ctx=canvas.getContext('2d');
  const paint=()=>{
   const at=Number.isFinite(media.duration)&&media.duration>0?media.currentTime/media.duration:0;
   ctx.clearRect(0,0,canvas.width,canvas.height);
   for(let x=0;x<canvas.width;x++){
    const h=Math.min(1,peaks[Math.min(peaks.length-1,Math.floor(x*peaks.length/canvas.width))]||0)*56;
    ctx.fillStyle=x/canvas.width<at?'#15584c':'#8fb5ab';
    ctx.fillRect(x,60-h,1,Math.max(1,h*2));
   }
  };
  canvas.onclick=e=>{if(Number.isFinite(media.duration)&&canvas.clientWidth)media.currentTime=media.duration*Math.max(0,Math.min(1,e.offsetX/canvas.clientWidth));};
  for(const event of ['timeupdate','seeked','durationchange'])media.addEventListener(event,paint);
  paint();
 }
 const ready=(async()=>{
  let ref;
  try{
   ref=resolve(wiki,title);
   if(!VIEWABLE.test(ref.mime))throw Error('Unsupported media type');
  }catch(error){fail(tr('Mediereferencen er ugyldig.','The media reference is invalid.'));throw error;}
  if(ref.size>MAX_VIEW){
   const error=Error('Media above viewer limit');
   fail(tr('Filen er '+amount(ref.size,tr)+'. Visningen kan højst åbne 128 MB endnu.','This file is '+amount(ref.size,tr)+'. The viewer can only open up to 128 MB so far.'));throw error;
  }
  let blob;
  try{
   blob=await source.load(ref,{signal,onProgress:(done,total)=>{if(!closed)status.textContent=tr('Henter ','Loading ')+amount(done,tr)+tr(' af ',' of ')+amount(total,tr);}});
  }catch(error){fail(tr('Den private fil kunne ikke læses. Kontrollér adgangen, og åbn den igen.','The private file could not be read. Check access and reopen it.'));throw error;}
  if(closed)throw Error('Media read cancelled');
  const kind=ref.mime.split('/')[0];
  url=URL.createObjectURL(blob);
  media=doc.createElement(kind==='image'?'img':kind);
  if(kind==='image')media.alt=title;
  else{media.controls=true;media.preload='metadata';media.playsInline=true;media.setAttribute('aria-label',title);}
  const shown=new Promise((ok,bad)=>{
   media.addEventListener(kind==='image'?'load':'loadedmetadata',ok,{once:true});
   media.addEventListener('error',()=>bad(Error('Media format not playable')),{once:true});
   signal.addEventListener('abort',()=>bad(Error('Media read cancelled')),{once:true});
  });
  box.append(media);media.src=url;
  try{await shown;}
  catch(error){fail(tr('Browseren kan ikke vise dette format.','This browser cannot show this format.'));throw error;}
  status.hidden=true;
  if(kind==='audio'&&computePeaks&&ref.size<=MAX_WAVEFORM){
   // Playback already works; a missing waveform is not an error.
   try{const peaks=await computePeaks(await blob.arrayBuffer());if(!closed&&peaks&&peaks.length)drawWaveform(peaks);}catch(error){console.warn('Waveform unavailable:',error&&error.message);}
  }
  if(closed)throw Error('Media read cancelled');
  const info=Object.freeze({kind,title,url,media,reference:ref});
  if(onReady)onReady(info);
  return info;
 })();
 ready.catch(()=>{});
 return Object.freeze({element:box,ready,destroy});
}
// One item is loaded at a time. Closing or moving on cancels and frees it.
function openLightbox({document:doc=globalThis.document,wiki,titles,index=0,bridge,store,computePeaks,mountPdf,extras}={}){
 if(!Array.isArray(titles)||!titles.length)throw Error('No media to show');
 const tr=language(wiki),before=doc.activeElement;
 let at=Math.max(0,Math.min(titles.length-1,index)),view=null,extra=null,closed=false;
 const dlg=doc.createElement('dialog'),bar=doc.createElement('div'),name=doc.createElement('strong'),count=doc.createElement('span'),stage=doc.createElement('div');
 dlg.className='forge-lightbox';bar.className='forge-lightbox-bar';stage.className='forge-lightbox-stage';
 function button(label,click){const b=doc.createElement('button');b.type='button';b.textContent=label;b.onclick=click;bar.append(b);return b;}
 bar.append(name,count);
 const previous=button(tr('Forrige','Previous'),()=>step(-1)),next=button(tr('Næste','Next'),()=>step(1));
 const zoom=button(tr('Fuld størrelse','Full size'),()=>setZoom(!stage.classList.contains('forge-lightbox-zoomed')));
 button(tr('Luk','Close'),()=>dlg.close());
 dlg.append(bar,stage);doc.body.append(dlg);
 function setZoom(on){
  stage.classList.toggle('forge-lightbox-zoomed',on);
  zoom.textContent=on?tr('Tilpas til skærm','Fit to screen'):tr('Fuld størrelse','Full size');
 }
 function clear(){
  if(extra){try{extra.destroy();}catch(_){}extra=null;}
  if(view){view.destroy();view=null;}
  stage.replaceChildren();setZoom(false);zoom.hidden=true;
 }
 function show(){
  clear();
  const title=titles[at],t=wiki.getTiddler(title),isPdf=!!t&&t.fields.type==='application/pdf';
  name.textContent=title;dlg.setAttribute('aria-label',title);
  count.textContent=titles.length>1?(at+1)+' / '+titles.length:'';
  previous.disabled=at===0;next.disabled=at===titles.length-1;
  previous.hidden=next.hidden=titles.length<2;
  if(isPdf&&mountPdf){view=mountPdf(stage,title);return;}
  const current=view=mount(stage,{wiki,title,bridge,store,computePeaks});
  current.ready.then(info=>{
   if(closed||view!==current)return;
   if(info.kind==='image'){zoom.hidden=false;info.media.onclick=()=>zoom.click();}
   if(extras)extra=extras(stage,info)||null;
  }).catch(()=>{});
 }
 function step(delta){const to=at+delta;if(closed||to<0||to>=titles.length)return false;at=to;show();return true;}
 dlg.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  // Arrow keys already mean "seek" in players, sliders and waveform editors.
  if(e.target.closest&&e.target.closest('audio,video,input,textarea,select,[tabindex]'))return;
  const direction=e.key==='ArrowRight'?1:-1;
  const turned=view&&typeof view.next==='function'?(direction>0?view.next():view.previous()):step(direction);
  if(turned)e.preventDefault();
 });
 dlg.addEventListener('close',()=>{
  if(closed)return;
  clear();closed=true;dlg.remove();
  if(before&&before.isConnected&&before.focus)before.focus();
 });
 dlg.showModal();show();
 return Object.freeze({element:dlg,next:()=>step(1),previous:()=>step(-1),index:()=>at,close:()=>dlg.close()});
}
const css=`
.forge-lightbox{width:min(94vw,1100px);max-width:none;max-height:94vh;border:0;border-radius:10px;padding:14px;background:#fff;color:#123831;font:15px/1.5 system-ui}
.forge-lightbox::backdrop{background:#13262bd9}
.forge-lightbox-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}
.forge-lightbox-bar strong{overflow-wrap:anywhere}
.forge-lightbox-bar span{margin-right:auto;color:#47635c}
.forge-lightbox button{font:inherit;min-height:44px;background:#15584c;color:#fff;border:0;border-radius:6px;padding:6px 12px}
.forge-lightbox button:disabled{opacity:.45}
.forge-lightbox [hidden]{display:none}
.forge-lightbox-stage{overflow:auto;max-height:78vh}
.forge-media-view :is(img,video){display:block;max-width:100%;max-height:74vh;margin:auto}
.forge-media-view img{cursor:zoom-in}
.forge-lightbox-zoomed .forge-media-view img{max-width:none;max-height:none;cursor:zoom-out}
.forge-media-view audio{display:block;width:100%}
.forge-media-waveform{display:block;width:100%;height:120px;margin-top:10px;cursor:pointer}
.forge-media-error{color:#842014}
.forge-private-media{margin:.5em 0}
.forge-private-media img{cursor:zoom-in}
.forge-private-media button{font:inherit;min-height:36px;background:none;color:#15584c;border:1px solid #b9cdc6;border-radius:8px;padding:4px 12px;margin:6px 6px 0 0;cursor:pointer}
.forge-private-media button:hover{background:#eef5f2}
.forge-private-media canvas{max-width:100%}
.forge-media-hint{margin:6px 0 0;font-size:.9em;color:#6d4d10}
.forge-media-hint :is(button,a){margin:0 0 0 8px;min-height:0;padding:0;border:0;background:none;font:inherit;color:#15584c;text-decoration:underline;cursor:pointer}
`;
exports.createStore=createStore;exports.amount=amount;exports.language=language;exports.mount=mount;exports.openLightbox=openLightbox;exports.css=css;
exports.limits=Object.freeze({view:MAX_VIEW,waveform:MAX_WAVEFORM});
})();
