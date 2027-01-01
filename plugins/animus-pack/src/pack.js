/*\
title: $:/plugins/huwiki/animus-pack/pack.js
type: application/javascript
module-type: library

A large animation in one JSON file beside the wiki. The file is an ordinary list of tiddlers.

It is read once, when the wiki opens, and then everything is in memory as always. What is
exactly as in the file is left out when the wiki is saved. What has been changed, added or
deleted since is saved in the wiki itself, so nothing depends on the file being written. When
the pack is updated, all of it goes into the file at once and the wiki is small again.
\*/
"use strict";
const TAG="$:/tags/huwiki/AniMusPack",SHA="animus-pack-revision",GONE="animus-pack-deleted",ID="drive-file-id",END=".animus.json";
const SERVER="$:/plugins/huwiki/file-uploads/wiki-folder.js",STATUS="$:/temp/huwiki/animus-pack/";
const packs=new Map();      // pack tiddler -> {base: Map(title -> tiddler as in the file), revision, state, ...}
const wiki=()=>$tw.wiki,fields=t=>wiki().getTiddler(t)?.fields||{};
const da=()=>!wiki().getTiddlerText("$:/language","").includes("/en")&&wiki().getTiddlerText("$:/language","").startsWith("$:/languages/da");
const say=(d,e)=>da()?d:e;
const problem=(d,e,code)=>Object.assign(Error(e),{da:d,en:e,code});
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const sha=async blob=>hex(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()));
const list=()=>wiki().filterTiddlers("[all[tiddlers]tag["+TAG+"]!has[draft.of]]");
const gone=p=>$tw.utils.parseStringArray(String(fields(p)[GONE]||""))||[];
const strings=t=>t.getFieldStrings();
const same=(a,b)=>{const x=strings(a),y=strings(b),k=Object.keys(x);return k.length===Object.keys(y).length&&k.every(n=>x[n]===y[n]);};
// A draft or a list of packs never goes in a pack, and a tiddler only goes in one.
function owner(title){for(const [p,x] of packs)if(x.base.has(title))return p;return null;}
// True when the file holds exactly this tiddler: it is then left out of the saved wiki.
function held(title){const t=wiki().getTiddler(title);if(!t)return false;for(const x of packs.values())if(x.base.get(title)===t)return true;return false;}
function put(p,add){wiki().addTiddler(new $tw.Tiddler(wiki().getTiddler(p),add));}
function status(p,state,text){const x=packs.get(p);if(x)x.state=state;wiki().addTiddler({title:STATUS+p,state,text:text||"",count:String(count(p)),held:String(x?.base.size||0),size:String(x?.size||fields(p)["animus-pack-size"]||"")});total();}
function total(){let n=0;for(const p of packs.keys())n+=count(p);const t=STATUS+"total";if(wiki().getTiddlerText(t)!==String(n))wiki().addTiddler({title:t,text:String(n)});}

// ---- What belongs to an animation --------------------------------------------------------
// Scenes, film, scores, voices, figures and pictures that it names, and what they name in turn.
// Pages with text stay in the wiki: they are small, and the links still work without the file.
function belongs(title){
 const t=wiki().getTiddler(title);
 if(!t||t.fields["draft.of"]||title.startsWith("$:/state/")||title.startsWith("$:/temp/")||t.hasTag(TAG))return false;
 if(t.fields["plugin-type"])return carried(t);
 const type=t.fields.type||"";
 return type==="application/json"||/^(?:image|audio|video)\//.test(type)||!!t.fields["abc-source"]||!!t.fields["animus-cue-score"]||/^\s*X:\s*\d/.test(t.fields.text||"");
}
// A plugin with only pictures and data can be read later than the wiki. One with code cannot.
function carried(t){
 if(t.fields["plugin-type"]!=="plugin"||(t.fields.text||"").length<300000)return false;
 try{return Object.values(JSON.parse(t.fields.text).tiddlers).every(x=>x.type!=="application/javascript"&&!x["module-type"]);}catch(e){return false;}
}
function named(value,add){
 if(typeof value==="string")add(value);
 else if(Array.isArray(value))value.forEach(v=>named(v,add));
 else if(value&&typeof value==="object")Object.values(value).forEach(v=>named(v,add));
}
// Loosely also takes pages that the animation names, for a wiki that does not have them.
function collect(roots,loosely){
 const found=new Set(),queue=[...roots];
 const add=x=>{
  if(!x||x.length>500||found.has(x))return;
  if(wiki().tiddlerExists(x))queue.push(x);
  else if(wiki().isShadowTiddler(x)){const s=wiki().getShadowSource(x);if(s&&wiki().tiddlerExists(s)&&!found.has(s))queue.push(s);}
 };
 while(queue.length){
  const title=queue.pop();if(found.has(title)||!belongs(title)&&!(loosely&&!title.startsWith("$:/")&&!fields(title)["draft.of"]))continue;
  found.add(title);const t=wiki().getTiddler(title);if(t.fields["plugin-type"])continue;
  for(const [name,value] of Object.entries(t.fields))if(typeof value==="string"&&name!=="text"&&name!=="title")add(value);
  if(t.fields.type==="application/json"){try{named(JSON.parse(t.fields.text),add);}catch(e){}}
 }
 return [...found];
}
const ROOTS="[all[tiddlers]cutout-project[yes]cutout-kind[theatre]!has[draft.of]sort[title]]";
// Films that are in no pack, or in this one
const animations=()=>wiki().filterTiddlers(ROOTS).filter(t=>!owner(t));
const weigh=titles=>titles.reduce((n,t)=>{const f=wiki().getTiddler(t)?.fields||{};return n+(f.text||"").length+300;},0);
// What the pack should hold now: what it held, and what the animation has come to name since.
function members(p){
 const x=packs.get(p),mine=new Set(),roots=$tw.utils.parseStringArray(String(fields(p)["animus-pack-films"]||""))||[];
 for(const t of x?x.base.keys():[])if(wiki().tiddlerExists(t))mine.add(t);
 for(const t of collect(roots)){const o=owner(t);if(!o||o===p)mine.add(t);}
 return [...mine].sort();
}
function count(p){
 const x=packs.get(p);if(!x||!x.loaded)return 0;
 let n=0;for(const t of members(p))if(x.base.get(t)!==wiki().getTiddler(t))n++;
 for(const t of x.base.keys())if(!wiki().tiddlerExists(t))n++;
 return n;
}

// ---- The file ------------------------------------------------------------------------------
const dock=()=>window.tiddlyDockPacks||null;
const inDock=()=>!!window.__TIDDLYDOCK_CONTEXT__;
const server=()=>{try{const s=$tw.modules.titles[SERVER]&&$tw.modules.execute(SERVER);return s&&s.server&&s.server()==="yes"?s:null;}catch(e){return null;}};
// Where a new edition can be written from here. Otherwise it is downloaded.
const place=()=>dock()?.update?"drive":server()?"server":"download";
async function fetched(p,progress){
 const f=fields(p),id=f[ID];
 if(inDock()){
  for(let n=0;!dock()&&n<150;n++)await new Promise(r=>setTimeout(r,200));
  if(!dock())throw problem("Denne TiddlyDock kan ikke læse AniMus-pakker.","This TiddlyDock cannot read AniMus packs.","old");
  if(!id)throw problem("Pakken ligger ikke på Drev endnu. Vælg filen, eller åbn wikien der, hvor pakken ligger.","The pack is not on Drive yet. Choose the file, or open the wiki where the pack is.","missing");
  try{const r=await dock().read(id,progress);return {text:r.text,revision:r.revision,size:r.size,canEdit:r.canEdit};}
  catch(e){
   if(e.code==="access")throw problem("Du skal vælge pakken på Drev én gang. Er den ikke på listen, er den ikke delt med dig.","You must select the pack on Drive once. If it is not on the list, it is not shared with you.","access");
   throw e;
  }
 }
 let r;try{r=await fetch(f._canonical_uri,{cache:"no-store"});}
 catch(e){throw problem("Pakken kan ikke læses herfra. Vælg filen “"+name(p)+"” på enheden.","The pack cannot be read from here. Choose the file “"+name(p)+"” on the device.","choose");}
 if(!r.ok)throw problem("Pakken blev ikke fundet ved siden af wikien (svar "+r.status+").","The pack was not found beside the wiki (answer "+r.status+").","choose");
 const blob=await r.blob();return {text:await blob.text(),revision:await sha(blob),size:blob.size,canEdit:true};
}
const name=p=>{const f=fields(p);if(f["animus-pack-file"])return f["animus-pack-file"];try{return decodeURIComponent(String(f._canonical_uri).split("/").pop());}catch(e){return p+END;}};
function take(p,file){
 let items;try{items=JSON.parse(file.text);}catch(e){}
 if(!Array.isArray(items)||!items.length||items.some(f=>!f||typeof f.title!=="string"||Object.values(f).some(v=>typeof v!=="string")))throw problem("Filen er ikke en hel AniMus-pakke.","The file is not a complete AniMus pack.","broken");
 const x={base:new Map(),revision:file.revision,size:file.size,canEdit:file.canEdit,loaded:true,both:[]},away=new Set(gone(p)),moved=!!fields(p)[SHA]&&fields(p)[SHA]!==file.revision,plugins=[];
 // First the whole list, so that the tiddlers are known as the pack's when the wiki hears of them
 const fresh=[];
 for(const f of items){
  const t=new $tw.Tiddler(f),mine=wiki().getTiddler(f.title);
  if(mine&&same(mine,t))x.base.set(f.title,mine);
  else{x.base.set(f.title,t);if(mine){if(moved)x.both.push(f.title);}else if(!away.has(f.title))fresh.push(t);}
 }
 packs.set(p,x);
 for(const t of fresh){wiki().addTiddler(t);x.base.set(t.fields.title,wiki().getTiddler(t.fields.title));}
 return x;
}
async function load(p,file){
 status(p,"loading");
 try{
  const x=take(p,file||await fetched(p));
  const left=gone(p).filter(t=>x.base.has(t)&&!wiki().tiddlerExists(t)),add={};
  if($tw.utils.stringifyList(left)!==String(fields(p)[GONE]||""))add[GONE]=left.length?$tw.utils.stringifyList(left):undefined;
  // Written by the same changes as the wiki already has, or by nobody else: nothing to choose
  if(!x.both.length&&fields(p)[SHA]!==x.revision)add[SHA]=x.revision;
  if(Object.keys(add).length)put(p,add);
  status(p,x.both.length?"both":"ready");
 }catch(e){status(p,e.code==="access"?"access":e.code==="choose"||e.code==="missing"?"choose":"failed",(da()?e.da:e.en)||message(e));throw e;}
}
const message=e=>({conflict:say("En anden har ændret pakken imens. Intet er overskrevet. Dine ændringer ligger i wikien. Genindlæs wikien, og prøv igen.","Somebody else changed the pack meanwhile. Nothing was overwritten. Your changes are in the wiki. Reload the wiki and try again."),
 cancelled:say("Der blev ikke valgt en mappe.","No folder was chosen."),access:say("Du har ikke adgang til at skrive i pakken.","You may not write in the pack."),size:say("Pakken er for stor.","The pack is too large.")}[e.code]||(da()?e.da:e.en)||e.message||String(e));
function body(titles){return new Blob(["[\n"+titles.map(t=>JSON.stringify(strings(wiki().getTiddler(t)))).join(",\n")+"\n]"],{type:"application/json"});}
function download(blob,file){const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=file;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
function settle(p,titles,tiddlers,file,address){
 // Changes made while the file was being written are not in it, and stay changes
 packs.set(p,{base:new Map(titles.map((t,n)=>[t,tiddlers[n]])),revision:file.revision,size:file.size,canEdit:true,loaded:true,both:[]});
 const left=[...titles].filter(t=>!wiki().tiddlerExists(t));
 put(p,{...address,[SHA]:file.revision,"animus-pack-size":String(file.size),[GONE]:left.length?$tw.utils.stringifyList(left):undefined});
}
const clean=s=>s.replace(/[\x00-\x1f\x7f\/\\:*?"<>|\[\]{}]+/g,"-").replace(/^[\s.]+/,"").trim().slice(0,120)||"AniMus";

// ---- What the buttons do -------------------------------------------------------------------
async function make(film){
 const titles=collect([film]).filter(t=>!owner(t)).sort(),tiddlers=titles.map(t=>wiki().getTiddler(t)),where=place();
 if(!titles.length)throw problem("Der er ikke noget at lægge i pakken.","There is nothing to put in the pack.");
 const label=clean(film.replace(/\s*[·(–-]*\s*\(?film\)?\s*$/i,"")||film);
 let p=say("AniMus-pakke · ","AniMus pack · ")+label;p=wiki().generateNewTitle(p);
 const file=clean(p.replace(/^AniMus[- ](?:pakke|pack) · /,""))+END,blob=body(titles),revision=await sha(blob);
 let address;
 if(where==="drive"){const r=await dock().create({name:file,blob,progress:progress(film)});if(r.revision!==revision)throw problem("Drev bekræftede ikke pakken.","Drive did not confirm the pack.");address={_canonical_uri:r.address,[ID]:r.id};}
 else if(where==="server")address={_canonical_uri:await serve(file,blob,film)};
 else address={_canonical_uri:"./"+encodeURIComponent(file)};
 const t={title:p,tags:[TAG],text:"{{||$:/plugins/huwiki/animus-pack/view}}","animus-pack-films":$tw.utils.stringifyList([film]),"animus-pack-file":file,...wiki().getCreationFields(),...wiki().getModificationFields()};
 wiki().addTiddler(new $tw.Tiddler(t,address));
 if(where==="download"){
  // Nothing leaves the wiki until the file has been found beside it
  put(p,{"animus-pack-size":String(blob.size)});packs.set(p,{base:new Map(),loaded:false,both:[]});download(blob,file);
  status(p,"placed",say("Læg filen “"+file+"” i samme mappe som wikien, og genindlæs wikien. Indtil da ligger alt stadig i wikien.","Put the file “"+file+"” in the same folder as the wiki, and reload the wiki. Until then everything is still in the wiki."));
 }else{settle(p,titles,tiddlers,{revision,size:blob.size},{});status(p,"ready");}
 return p;
}
async function serve(file,blob,p){
 const S="$:/plugins/huwiki/file-uploads/safe.js",s=$tw.modules.execute(S),spot=s.places().find(x=>x.name==="wiki-folder");
 if(!spot)throw problem("Wikiens mappe kan ikke bruges lige nu.","The wiki's folder cannot be used right now.");
 const r=await s.send(spot,new File([blob],file,{type:"application/json"}),{title:file,progress:progress(p)});return r.address;
}
let shown=0;
const progress=p=>part=>{if(Date.now()-shown>400){shown=Date.now();wiki().addTiddler({title:STATUS+"progress",text:Math.floor(part*100)+" %",pack:p});}};
async function update(p){
 const x=packs.get(p);if(!x||!x.loaded)throw problem("Pakken er ikke læst. Derfor bliver den heller ikke overskrevet.","The pack has not been read, so it is not written over either.");
 if(x.both.length)throw problem("Vælg først, hvilken udgave der skal gælde.","First choose which edition to keep.");
 const where=place(),titles=members(p),tiddlers=titles.map(t=>wiki().getTiddler(t)),blob=body(titles),revision=await sha(blob);
 status(p,"saving");
 try{
  let address={};
  if(where==="drive"){
   if(!fields(p)[ID]){const r=await dock().create({name:name(p),blob,progress:progress(p)});address={_canonical_uri:r.address,[ID]:r.id};}
   else if(revision!==x.revision)await dock().update({id:fields(p)[ID],blob,revision:x.revision,progress:progress(p)});
  }else if(where==="server")address={_canonical_uri:await serve(name(p),blob,p)};
  else{
   download(blob,name(p));
   status(p,"placed",say("Erstat den gamle fil “"+name(p)+"” ved siden af wikien med den nye, og genindlæs. Indtil da ligger ændringerne i wikien.","Replace the old file “"+name(p)+"” beside the wiki with the new one, and reload. Until then the changes are in the wiki."));return;
  }
  settle(p,titles,tiddlers,{revision,size:blob.size},address);status(p,"ready",say("Pakken er opdateret.","The pack is updated."));
 }catch(e){status(p,"ready",message(e));throw e;}
}
// Two editions of the same tiddler, after somebody else has updated the pack
function choose(p,pack){
 const x=packs.get(p);if(!x)return;
 if(pack)for(const t of x.both){wiki().addTiddler(x.base.get(t));x.base.set(t,wiki().getTiddler(t));}
 x.both=[];put(p,{[SHA]:x.revision});status(p,"ready");
}
// Everything back in the wiki. The file is left alone.
function dissolve(p){
 const x=packs.get(p);if(!x||!x.loaded)throw problem("Pakken er ikke læst endnu.","The pack has not been read yet.");
 const titles=[...x.base.keys()];packs.delete(p);wiki().deleteTiddler(p);wiki().deleteTiddler(STATUS+p);total();
 for(const t of titles)if(wiki().tiddlerExists(t))wiki().addTiddler(new $tw.Tiddler(wiki().getTiddler(t)));
}
// The pack as an ordinary file for another wiki, changes included. With the plugins it also
// works in an empty one: AniMus, what AniMus needs (CutOut, ABC), and the pages that show it.
function needed(){
 const out=[],queue=["$:/plugins/huwiki/musical"];
 while(queue.length){
  const t=queue.shift();if(out.includes(t)||!wiki().tiddlerExists(t))continue;out.push(t);
  queue.push(...($tw.utils.parseStringArray(String(fields(t).dependents||""))||[]));
 }
 return out;
}
const missing=()=>{const t="$:/plugins/huwiki/musical";return [t,...($tw.utils.parseStringArray(String(fields(t).dependents||"$:/plugins/huwiki/cutout $:/plugins/huwiki/abc")))].filter(x=>!wiki().tiddlerExists(x));};
function pages(p){
 const films=$tw.utils.parseStringArray(String(fields(p)["animus-pack-films"]||""))||[];
 return wiki().filterTiddlers("[all[tiddlers]!is[system]!has[draft.of]]").filter(t=>{const f=fields(t);return (!f.type||f.type==="text/vnd.tiddlywiki")&&!wiki().getTiddler(t).hasTag(TAG)&&films.some(x=>f["animus-scene"]===x||(f.text||"").includes('"'+x+'"'));});
}
function share(p,all){
 const x=packs.get(p);if(!x||!x.loaded)throw problem("Pakken er ikke læst endnu.","The pack has not been read yet.");
 let titles=members(p);
 if(all){
  // A page may also name a score of its own, which the film does not
  const on=pages(p),also=on.flatMap(t=>[fields(t)["animus-score"],...[...(fields(t).text||"").matchAll(/\b(?:scene|score)="([^"]+)"/g)].map(m=>m[1])]).filter(t=>t&&wiki().tiddlerExists(t));
  titles=[...new Set([...needed(),...titles,...on,...collect([...titles.filter(t=>fields(t).type==="application/json"),...also],true)].filter(t=>wiki().tiddlerExists(t)&&!wiki().getTiddler(t).hasTag(TAG)))];
 }
 download(body(titles),all?name(p).slice(0,-END.length)+say(".med-plugins.json",".with-plugins.json"):name(p));
}
Object.assign(exports,{needed,missing,pages,share,TAG,STATUS,packs,list,owner,held,collect,animations,weigh,members,count,place,load,make,update,choose,dissolve,body,download,name,message,gone,total,status,say,sha,GONE,dock});
