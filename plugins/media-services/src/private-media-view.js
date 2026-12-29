/*\
title: $:/plugins/huwiki/media-services/private-media-view.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Players for audio and video on Drive, and the loader that images share. Object
// URLs exist only while a file is shown; nothing is written to the wiki.
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
const MiB=1024*1024,STEP=4*MiB;
// The whole file is held in memory while shown, so this is a memory limit for
// the viewer, not a storage limit. Longer video needs a streaming path.
const MAX_VIEW=128*MiB;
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
function mount(host,{wiki,title,bridge,store,onReady}={}){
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
  if(closed)throw Error('Media read cancelled');
  const info=Object.freeze({kind,title,url,media,reference:ref});
  if(onReady)onReady(info);
  return info;
 })();
 ready.catch(()=>{});
 return Object.freeze({element:box,ready,destroy});
}
const css=`
.forge-media-view :is(img,video){display:block;max-width:100%;max-height:74vh;margin:auto}
.forge-media-view audio{display:block;width:100%}
.forge-media-error{color:#842014}
.forge-private-media{margin:.5em 0}
.forge-private-media button{font:inherit;min-height:36px;background:none;color:#15584c;border:1px solid #b9cdc6;border-radius:8px;padding:4px 12px;margin:6px 6px 0 0;cursor:pointer}
.forge-private-media button:hover{background:#eef5f2}
.forge-private-media canvas{max-width:100%}
.forge-media-hint{display:block;margin:6px 0 0;font-size:.9em;color:#6d4d10}
.forge-media-hint :is(button,a){margin:0 0 0 8px;min-height:0;padding:0;border:0;background:none;font:inherit;color:#15584c;text-decoration:underline;cursor:pointer}
`;
exports.createStore=createStore;exports.amount=amount;exports.language=language;exports.mount=mount;exports.css=css;
exports.limits=Object.freeze({view:MAX_VIEW});
})();
