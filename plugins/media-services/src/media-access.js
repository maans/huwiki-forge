/*\
title: $:/plugins/huwiki/media-services/media-access.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// One request for all private files a reader of the wiki has not opened up yet.
// Google gives access per person and per file, so without this every tiddler
// would show its own error. Nothing is written to the wiki.
const refs=require('$:/plugins/huwiki/media-services/media-reference.js');
// Every valid reference once, with the titles that use it.
function collect(wiki){
 const found=new Map();
 for(const title of wiki.filterTiddlers(refs.FILTER)){
  let ref;try{ref=refs.fromTiddler(wiki.getTiddler(title).fields);}catch(_){continue;}
  const key=JSON.stringify(ref),item=found.get(key);
  if(item)item.titles.push(title);else found.set(key,{key,ref,titles:[title]});
 }
 return found;
}
// Keeps track only. The host shows it: a number on its button, a menu item.
// onState gets {count, titles, busy, note, unshared}; note is null or {kind, titles}.
// `unshared` names this person's own files that others in the wiki cannot see yet.
function install({wiki,access,onState=()=>{}}){
 const known=new Set();
 let missing=[],unshared=[],sharing=0,note=null,busy=false,closed=false,running=null,again=false;
 const tell=()=>{if(!closed)onState(Object.freeze({count:missing.length,titles:missing.map(x=>x.titles[0]),busy,note,unshared:unshared.map(x=>x.titles[0])}));};
 // Draws the tiddlers again without editing the wiki.
 function redraw(list){for(const x of list)for(const title of x.titles){wiki.clearCache(title);wiki.enqueueTiddlerEvent(title);}}
 async function request(){
  if(busy||!missing.length)return;
  busy=true;note=null;tell();
  const asked=missing.slice();
  try{
   const done=await access.request(asked.map(x=>x.ref));
   if(done){
    const at=s=>new Set(done.filter(x=>x.status===s).map(x=>x.id)),ok=at('ok');
    const given=missing.filter(x=>ok.has(x.ref.id));
    missing=missing.filter(x=>!ok.has(x.ref.id));for(const x of given)known.add(x.key);
    for(const kind of ['changed','failed','skipped']){
     const ids=at(kind),titles=missing.filter(x=>ids.has(x.ref.id)).map(x=>x.titles[0]);
     if(titles.length){note={kind,titles};break;}
    }
    redraw(given);
   }
  }catch(_){note={kind:'closed',titles:[]};}
  busy=false;tell();check();
 }
 async function look(){
  try{
   do{
    again=false;const all=collect(wiki);
    missing=missing.filter(x=>all.has(x.key));
    const waiting=new Set(missing.map(x=>x.key)),fresh=[...all.values()].filter(x=>!known.has(x.key)&&!waiting.has(x.key));
    if(fresh.length){
     const lack=new Set((await access.missing(fresh.map(x=>x.ref))).map(x=>JSON.stringify(x)));
     for(const x of fresh)if(lack.has(x.key)){missing.push(x);note=null;}else known.add(x.key);
    }
   }while(again&&!closed);
  }catch(_){/* Each tiddler still shows its own message; the next change tries again. */}
 }
 // Only the latest answer counts; an earlier one may be out of date.
 async function checkSharing(){
  if(closed||typeof access.unshared!=='function')return;
  const turn=++sharing,all=[...collect(wiki).values()].filter(x=>known.has(x.key));
  let list=[];
  try{if(all.length)list=(await access.unshared(all.map(x=>x.ref))).map(x=>JSON.stringify(x));}catch(_){return;}
  if(closed||turn!==sharing)return;
  const next=all.filter(x=>list.includes(x.key)),was=new Set(unshared.map(x=>x.key)),is=new Set(next.map(x=>x.key));
  const changed=[...next.filter(x=>!was.has(x.key)),...unshared.filter(x=>!is.has(x.key))];
  unshared=next;if(changed.length){redraw(changed);tell();}
 }
 function check(){
  if(closed||busy)return Promise.resolve();
  if(running){again=true;return running;}
  return running=look().then(()=>{running=null;if(!busy)tell();checkSharing();});
 }
 const onChange=changes=>{if(Object.keys(changes).some(t=>{const x=wiki.getTiddler(t);return x?x.fields['drive-file-id']||x.fields['forge-media-ref']:missing.some(m=>m.titles.includes(t));}))check();};
 wiki.addEventListener('change',onChange);
 const ready=check();
 return {ready,check,checkSharing,request,isUnshared:ref=>{const key=JSON.stringify(refs.validate(ref));return unshared.some(x=>x.key===key);},lacks:ref=>{const key=JSON.stringify(refs.validate(ref));return missing.some(x=>x.key===key);},destroy(){closed=true;wiki.removeEventListener('change',onChange);}};
}
exports.install=install;exports.collect=collect;
})();
