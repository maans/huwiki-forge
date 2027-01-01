/*\
title: $:/plugins/huwiki/animus-pack/startup.js
type: application/javascript
module-type: startup
\*/
"use strict";
exports.name="animus-pack";exports.platforms=["browser"];exports.after=["startup"];exports.synchronous=true;
exports.startup=()=>{
 const P=require("$:/plugins/huwiki/animus-pack/pack.js"),wiki=$tw.wiki;
 $tw.animusPacks=Object.freeze({held:P.held}); // TiddlyDock asks what the wiki need not save
 // A wiki that knows the pack but has not read it must not lose what it says about it
 const started=new Set(),begin=()=>{for(const p of P.list())if(!started.has(p)&&!P.packs.has(p)){started.add(p);P.load(p).catch(e=>console.warn("AniMus pack:",p,e.message));}};
 let timer=null;
 wiki.addEventListener("change",changes=>{
  let mine=false;
  for(const [p,x] of P.packs){
   if(changes[p]&&!wiki.tiddlerExists(p)){
    // The pack's own tiddler was deleted: its content is the wiki's again, and is saved there
    P.packs.delete(p);started.delete(p);for(const t of x.base.keys())if(wiki.tiddlerExists(t))wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(t)));
    continue;
   }
   if(!x.loaded)continue;
   const hit=Object.keys(changes).filter(t=>x.base.has(t));if(hit.length)mine=true;
   if(hit.some(t=>!wiki.tiddlerExists(t))||P.gone(p).some(t=>wiki.tiddlerExists(t))){
    const now=$tw.utils.stringifyList([...x.base.keys()].filter(t=>!wiki.tiddlerExists(t)));
    if(now!==$tw.utils.stringifyList(P.gone(p)))wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler(p),{[P.GONE]:now||undefined}));
   }
  }
  if(mine||Object.keys(changes).some(t=>changes[t].modified&&/json|image|audio/.test(wiki.getTiddler(t)?.fields.type||""))){
   clearTimeout(timer);timer=setTimeout(()=>{for(const [p,x] of P.packs)if(x.loaded&&x.state==="ready"){const s=wiki.getTiddler(P.STATUS+p),n=String(P.count(p));if(s&&s.fields.count!==n)P.status(p,"ready");}},800);
  }
  if(P.list().some(p=>!started.has(p)&&!P.packs.has(p)))begin();
 });
 const act=(name,run)=>$tw.rootWidget.addEventListener(name,e=>{
  const key=P.STATUS+"note";wiki.addTiddler({title:P.STATUS+"busy",text:"yes"});wiki.deleteTiddler(key);
  Promise.resolve().then(()=>run(e.param)).catch(x=>wiki.addTiddler({title:key,text:P.message(x)})).finally(()=>{wiki.deleteTiddler(P.STATUS+"busy");wiki.deleteTiddler(P.STATUS+"progress");});
 });
 act("tm-animus-pack-make",async film=>{const p=await P.make(film);started.add(p);new $tw.Story({wiki}).navigateTiddler(p);});
 act("tm-animus-pack-update",p=>P.update(p));
 act("tm-animus-pack-keep-wiki",p=>P.choose(p,false));
 act("tm-animus-pack-keep-pack",p=>P.choose(p,true));
 act("tm-animus-pack-dissolve",p=>P.dissolve(p));
 act("tm-animus-pack-retry",async p=>{
  const d=P.dock(),id=wiki.getTiddler(p)?.fields["drive-file-id"];
  if(d&&id&&wiki.getTiddler(P.STATUS+p)?.fields.state==="access"&&!await d.choose(id))return;
  await P.load(p).catch(()=>{});
 });
 act("tm-animus-pack-file",p=>new Promise((ok,bad)=>{
  const i=document.createElement("input");i.type="file";i.accept=".json,application/json";i.oncancel=()=>ok();
  i.onchange=async()=>{try{const f=i.files[0];await P.load(p,{text:await f.text(),revision:await P.sha(f),size:f.size,canEdit:true});ok();}catch(e){bad(e);}};i.click();
 }));
 // The whole pack as it is now, changes included
 act("tm-animus-pack-download",p=>P.share(p,false));
 act("tm-animus-pack-download-all",p=>P.share(p,true));
 window.addEventListener("tiddlydock-media",()=>wiki.addTiddler({title:P.STATUS+"place",text:P.place()}));
 wiki.addTiddler({title:P.STATUS+"place",text:P.place()});
 begin();
};
