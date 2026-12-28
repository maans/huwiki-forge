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
const {language}=require('$:/plugins/huwiki/media-services/private-media-view.js');
const css='.forge-media-access{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:890;box-sizing:border-box;width:min(560px,94vw);padding:14px 16px;background:#fff;color:#123831;border:1px solid #47736a;border-radius:12px;box-shadow:0 6px 24px #1233;font:15px/1.5 system-ui}.forge-media-access p{margin:0 0 8px}.forge-media-access button{font:inherit;min-height:44px;padding:8px 14px;margin-right:8px;border-radius:6px;border:1px solid #15584c;background:#fff;color:#15584c}.forge-media-access button:first-of-type{background:#15584c;color:#fff}.forge-media-access button:disabled{opacity:.5}';
// Every valid reference once, with the titles that use it.
function collect(wiki){
 const found=new Map();
 for(const title of wiki.filterTiddlers('[has[forge-media-ref]!has[draft.of]]')){
  let ref;try{ref=refs.fromTiddler(wiki.getTiddler(title).fields);}catch(_){continue;}
  const key=JSON.stringify(ref),item=found.get(key);
  if(item)item.titles.push(title);else found.set(key,{key,ref,titles:[title]});
 }
 return found;
}
function install({wiki,access,document:doc=document}){
 const tr=language(wiki),known=new Set();
 let bar=null,missing=[],note='',busy=false,hidden=false,closed=false,running=false,again=false;
 const add=(parent,tag,text)=>{const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el;};
 function draw(){
  if(closed||hidden||!missing.length){bar?.remove();bar=null;return;}
  if(!bar){bar=doc.createElement('section');bar.className='forge-media-access';bar.setAttribute('aria-label',tr('Adgang til filer','File access'));doc.body.append(bar);}
  bar.replaceChildren();add(bar,'style',css);
  const n=missing.length,first=missing[0].titles[0];
  add(bar,'p',tr('Du mangler adgang til ','You need access to ')+n+(n===1?tr(' fil i wikien: ',' file in this wiki: ')+first:tr(' filer i wikien.',' files in this wiki.')));
  const say=add(bar,'p',note||tr('Klik på Giv adgang, og markér filerne i Googles vindue.','Click Give access and select the files in the Google window.'));say.setAttribute('role','status');
  const go=add(bar,'button',tr('Giv adgang','Give access'));go.type='button';go.disabled=busy;
  const later=add(bar,'button',tr('Ikke nu','Not now'));later.type='button';later.disabled=busy;
  later.onclick=()=>{hidden=true;draw();};
  go.onclick=async()=>{
   if(busy)return;
   busy=true;note=tr('Åbner Googles vindue …','Opening the Google window …');draw();
   const asked=missing.slice();
   try{
    const done=await access.request(asked.map(x=>x.ref),{onProgress:(at,all)=>{note=tr('Kontrollerer fil ','Checking file ')+(at+1)+tr(' af ',' of ')+all+' …';draw();}});
    if(!done)note='';
    else{
     const at=s=>new Set(done.filter(x=>x.status===s).map(x=>x.id)),ok=at('ok'),changed=at('changed'),failed=at('failed'),skipped=at('skipped');
     const given=missing.filter(x=>ok.has(x.ref.id));
     missing=missing.filter(x=>!ok.has(x.ref.id));for(const x of given)known.add(x.key);
     const names=set=>{const l=missing.filter(x=>set.has(x.ref.id)).map(x=>x.titles[0]);return l.slice(0,3).join(', ')+(l.length>3?' …':'');},lines=[];
     if(changed.size)lines.push(names(changed)+tr(' er ændret på Drev. Den, der redigerer wikien, skal vælge filen igen.',' changed on Drive. A wiki editor must select it again.'));
     if(failed.size)lines.push(tr('Adgangen kunne ikke bekræftes for ','Access could not be confirmed for ')+names(failed)+'.');
     if(skipped.size)lines.push(tr('Ikke valgt: ','Not selected: ')+names(skipped)+tr('. Står en fil ikke i Googles vindue, er den ikke delt med dig på Drev.','. A file missing from the Google window is not shared with you on Drive.'));
     if(!lines.length&&missing.length)lines.push(tr('Fortsæt med de næste filer.','Continue with the next files.'));
     note=lines.join(' ');
     // Draw the files that failed before again, without editing the wiki.
     for(const x of given)for(const title of x.titles){wiki.clearCache(title);wiki.enqueueTiddlerEvent(title);}
    }
   }catch(_){note=tr('Googles vindue kunne ikke åbnes. Prøv igen.','The Google window could not be opened. Try again.');}
   busy=false;draw();check();
  };
 }
 async function check(){
  if(closed)return;
  if(running||busy){again=true;return;}
  running=true;
  try{
   do{
    again=false;const all=collect(wiki);
    missing=missing.filter(x=>all.has(x.key));
    const waiting=new Set(missing.map(x=>x.key)),fresh=[...all.values()].filter(x=>!known.has(x.key)&&!waiting.has(x.key));
    if(fresh.length){
     const lack=new Set((await access.missing(fresh.map(x=>x.ref))).map(x=>JSON.stringify(x)));
     for(const x of fresh)if(lack.has(x.key)){missing.push(x);hidden=false;note='';}else known.add(x.key);
    }
   }while(again&&!closed);
  }catch(_){/* Each tiddler still shows its own message; the next change tries again. */}
  running=false;if(!busy)draw();
 }
 const onChange=changes=>{if(Object.keys(changes).some(t=>{const x=wiki.getTiddler(t);return x?x.fields['forge-media-ref']:missing.some(m=>m.titles.includes(t));}))check();};
 wiki.addEventListener('change',onChange);
 const ready=check();
 return {ready,check,destroy(){closed=true;wiki.removeEventListener('change',onChange);draw();}};
}
exports.install=install;exports.collect=collect;
})();
