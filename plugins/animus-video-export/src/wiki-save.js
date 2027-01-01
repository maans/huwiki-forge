/*\
title: $:/plugins/huwiki/animus-video-export/wiki-save.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Stores a finished film where the wiki's other files are, and adds a small tiddler with its
// address. File Uploads knows the place; in TiddlyDock its own storage is enough. The film is
// never put inside the wiki. Without a place there is no button, and nothing else changes.
var UPLOADS="$:/plugins/huwiki/file-uploads/safe.js",TYPE="video/mp4";
function dock(){
 var h=window.tiddlyDockMediaUpload;
 return h&&typeof h.store==="function"&&(typeof h.accepts!=="function"||h.accepts(TYPE))?h:null;
}
function uploads(){
 var tw=window.$tw;if(!tw||!tw.modules||!tw.modules.titles||!tw.modules.titles[UPLOADS])return null;
 try{var u=tw.modules.execute(UPLOADS);return u&&u.places&&u.send?u:null;}catch(_){return null;}
}
function problem(da,en){var e=new Error(en);e.da=da;e.en=en;return e;}
// Where a film can go now: {label, limit, send(file,title,progress)}. Null: nowhere.
exports.place=function(danish){
 if(!window.$tw||!window.$tw.wiki)return null;
 var h=dock(),u=uploads(),p=u&&u.places()[0];
 if(!p&&!h)return null;
 if(h&&(!p||p.dock))return {label:danish?"Gem på Drev":"Save to Drive",dock:h,
  send:function(file,title,progress){return u&&p?u.send(p.name,file,{title:title,progress:progress}):h.store({title:title,name:title,blob:file,progress:progress});}};
 return {label:p.name==="github"?(danish?"Gem på GitHub":"Save on GitHub"):(danish?"Gem i wikiens mappe":"Save in the wiki's folder"),limit:p.limit,
  send:function(file,title,progress){return u.send(p.name,file,{title:title,progress:progress});}};
};
function clean(name){return String(name).replace(/[\x00-\x1f\x7f\/\\:*?"<>|\[\]{}]+/g,"-").replace(/\s+/g," ").replace(/^[\s.$]+/,"").trim()||"AniMus";}
// A new edition gets the next number. Nothing is written over.
function free(wiki,stem){
 var title=stem+".mp4",n=2;
 while(wiki.getTiddler(title))title=stem+" ("+(n++)+").mp4";
 return title;
}
// The tiddler that already has exactly this film on Drive
async function same(wiki,blob){
 var found=[];
 wiki.each(function(t,title){var f=t.fields;if(f["drive-file-sha256"]&&f._canonical_uri&&!f["draft.of"]&&Number(f["drive-file-size"])===blob.size)found.push(title);});
 if(!found.length||!window.crypto||!crypto.subtle)return null;
 var sum=new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),hash=Array.from(sum,function(b){return b.toString(16).padStart(2,"0");}).join("");
 return found.filter(function(title){return wiki.getTiddler(title).fields["drive-file-sha256"]===hash;})[0]||null;
}
// options: wiki, place, blob, name (without .mp4), overlay, progress(part). Gives {title, known}.
// Call it straight from the click: some places open a window of their own.
exports.save=async function(options){
 var wiki=options.wiki,place=options.place,blob=options.blob;
 if(place.limit&&blob.size>place.limit)throw problem("Filmen fylder "+Math.ceil(blob.size/1e6)+" MB og er for stor til GitHub. Hent den i stedet.","The film is "+Math.ceil(blob.size/1e6)+" MB, which is too large for GitHub. Download it instead.");
 if(place.dock&&place.dock.connect&&!(place.dock.label&&place.dock.label())){
  // Google's window for choosing a folder lies in the page, under this dialog, and is not
  // shown at all in full screen.
  var doc=options.overlay.ownerDocument;
  if(doc.fullscreenElement&&doc.exitFullscreen)try{await doc.exitFullscreen();}catch(_){}
  options.overlay.style.visibility="hidden";
  try{await place.dock.connect();}finally{options.overlay.style.visibility="";}
 }
 if(place.dock){var there=await same(wiki,blob);if(there)return {title:there,known:true};}
 var title=free(wiki,clean(options.name)),file=new File([blob],title,{type:TYPE});
 var result=await place.send(file,title,options.progress);
 if(result&&result.known)return {title:result.known,known:true};
 if(!result||typeof result.address!=="string"||!result.address.trim())throw problem("Filen blev ikke bekræftet.","The file was not confirmed.");
 // Somebody may have used the title while the film was on its way.
 title=free(wiki,title.slice(0,-4));
 wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title:title,type:TYPE},result.fields,{text:"","animus-film":"yes",_canonical_uri:result.address},wiki.getModificationFields()));
 return {title:title,known:false};
};
// The film as a file on this device, from wherever the tiddler says that it is.
exports.download=async function(tiddler){
 var f=tiddler.fields,h=window.tiddlyDockMediaUpload,name=/\.mp4$/i.test(f.title)?f.title:clean(f.title)+".mp4";
 function click(url,own){var a=document.createElement("a");a.href=url;if(own)a.download=name;else{a.target="_blank";a.rel="noopener";}document.body.appendChild(a);a.click();a.remove();}
 if(h&&typeof h.load==="function"&&f["drive-file-id"]){
  try{
   var url=URL.createObjectURL(await h.load(f));click(url,true);setTimeout(function(){URL.revokeObjectURL(url);},60000);return;
  }catch(error){throw Object.assign(error,{drive:"https://drive.google.com/file/d/"+encodeURIComponent(f["drive-file-id"])+"/view"});}
 }
 // A browser only saves straight away from the wiki's own address. Others open.
 var address=new URL(f._canonical_uri,location.href);
 click(address.href,address.protocol===location.protocol&&address.host===location.host);
};
exports.open=function(wiki,title){new $tw.Story({wiki:wiki}).navigateTiddler(title);};
})();
