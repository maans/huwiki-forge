/*\
title: $:/plugins/huwiki/site-publisher/drive-save.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// A button that saves the finished file on Google Drive and adds it to the wiki, so that it
// can be opened and downloaded there. Only when the wiki is open in TiddlyDock, which does
// the saving; everywhere else no button is made. The same text is in both publishers.
function host(win,type){
 var h=win.tiddlyDockMediaUpload;
 if(!h||typeof h.store!=="function")return null;
 // Older versions of TiddlyDock do not say what they take. They all take PDF files.
 return (typeof h.accepts==="function"?h.accepts(type):type==="application/pdf")?h:null;
}
exports.available=function(win,type){return !!host(win,type);};
function clean(name){return name.replace(/[\x00-\x1f\x7f\/\\:*?"<>|\[\]{}]+/g,"-").replace(/^\$:\/|^[\s.]+/,"").trim()||"fil";}
// Nothing in the wiki or on Drive is written over: a new edition gets the next number.
function free(wiki,name){
 var dot=name.lastIndexOf("."),stem=name.slice(0,dot),end=name.slice(dot),title=name,n=2;
 while(wiki.getTiddler(title))title=stem+" ("+(n++)+")"+end;
 return title;
}
async function same(wiki,blob){
 var sum=new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),hash=Array.from(sum,function(b){return b.toString(16).padStart(2,"0");}).join(""),found=null;
 wiki.each(function(t,title){var f=t.fields;if(!found&&f["drive-file-sha256"]===hash&&f._canonical_uri&&!f["draft.of"]&&title.indexOf("$:/")!==0)found=title;});
 return found;
}
// options: button, overlay, status(text,error), file() -> {blob,name,type}, close(), danish
exports.mount=function(options){
 var win=window,wiki=$tw.wiki,button=options.button,da=options.danish,busy=false,ready=false;
 function text(d,e){return da?d:e;}
 function draw(){button.hidden=!host(win,options.type);button.disabled=busy||!ready;}
 function open(title){options.close();new $tw.Story({wiki:wiki}).navigateTiddler(title);}
 function done(title,known){
  options.status(known?text("Filen ligger allerede på Drev og i wikien: ","The file is already on Drive and in the wiki: "):text("Gemt på Drev og i wikien: ","Saved on Drive and in the wiki: "));
  var link=document.createElement("button");link.type="button";link.textContent=title;link.className=button.className;link.onclick=function(){open(title);};
  options.statusNode.appendChild(link);
 }
 button.onclick=async function(){
  var h=host(win,options.type),file=options.file();
  if(busy||!h||!file)return;
  busy=true;draw();
  try{
   var blob=new Blob([file.blob],{type:options.type}),known=await same(wiki,blob);
   if(known){done(known,true);return;}
   if(h.connect){
    // Google's window for choosing a folder lies in the page, under this one.
    options.overlay.style.visibility="hidden";
    try{await h.connect();}finally{options.overlay.style.visibility="";}
   }
   var title=free(wiki,clean(file.name)),last=0,saving=text("Gemmer på Drev …","Saving on Drive …");
   options.status(saving);
   var result=await h.store({title:title,name:title,blob:blob,progress:function(part){if(Date.now()-last>400){last=Date.now();options.status(saving+" "+Math.floor(part*100)+" %");}}});
   if(!result||!result.address)throw new Error(text("Drev bekræftede ikke filen.","Drive did not confirm the file."));
   wiki.addTiddler(new $tw.Tiddler(wiki.getCreationFields(),{title:title,type:options.type},result.fields,{text:"",_canonical_uri:result.address},wiki.getModificationFields()));
   done(title,false);
  }catch(error){
   if(error&&error.name==="AbortError")options.status(text("Der blev ikke valgt en mappe. Filen er ikke gemt på Drev.","No folder was chosen. The file is not saved on Drive."));
   else if(/My Drive folder/.test(error&&error.message))options.status(text("Vælg en mappe på Mit drev. TiddlyDock kan ikke lægge filer på et fællesdrev.","Choose a folder in My Drive. TiddlyDock cannot put files on a shared drive."),true);
   else options.status(text("Filen blev ikke gemt på Drev: ","The file was not saved on Drive: ")+(error&&(da?error.da:error.en)||error&&error.message||error),true);
  }finally{busy=false;draw();}
 };
 // TiddlyDock may get ready a moment after the wiki
 win.addEventListener("tiddlydock-media",draw);draw();
 return {ready:function(now){ready=!!now;draw();},destroy:function(){win.removeEventListener("tiddlydock-media",draw);}};
};
})();
