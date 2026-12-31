(function(){
"use strict";
var Widget=require("$:/core/modules/widgets/widget.js").widget;
var editor="$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/";
var labels={
 "🔍 Zoom to Region":"🔍 Zoom ind på udsnit","↔ Full Track":"↔ Hele optagelsen",
 "▶ Play":"▶ Afspil","🎯 Set Start":"🎯 Sæt start","🎯 Set End":"🎯 Sæt slut",
 "⏎ Tap to Mark Start":"⏎ Markér start","⏎ Tap to Mark End":"⏎ Markér slut",
 "🔁 Loop":"🔁 Gentag","⏮ Pre-roll":"⏮ Hør start","⏭ Post-roll":"⏭ Hør slut",
 "🧲 Snap to Silence":"🧲 Find pause","Loading…":"Indlæser…",
 "← → nudge · Shift ±5s · S snap":"← → flyt · Skift ±5 s · S find pause",
 "Vertical zoom (amplitude)":"Lodret zoom","Vertical zoom: amplify quiet sections":"Forstør svage passager",
 "Play selected region (click waveform play button)":"Afspil det valgte udsnit",
 "Play audio and tap to set the start time":"Afspil og tryk for at sætte start",
 "Play audio and tap to set the end time":"Afspil og tryk for at sætte slut",
 "Toggle loop playback of selected region":"Slå gentagelse til eller fra",
 "Play 3s before and 2s after start handle":"Hør 3 s før og 2 s efter start",
 "Play 2s before and 3s after end handle":"Hør 2 s før og 3 s efter slut",
 "Snap both handles to nearest silence boundaries (S key)":"Flyt begge markører til nærmeste pause (S)"
};
function translate(box){
 for(const el of box.querySelectorAll("button,span,input")){
  if(el.childElementCount===0&&Object.hasOwn(labels,el.textContent))el.textContent=labels[el.textContent];
  if(Object.hasOwn(labels,el.title))el.title=labels[el.title];
 }
}
function LocalAudio(tree,options){this.initialise(tree,options);}
LocalAudio.prototype=Object.create(Widget.prototype);
LocalAudio.prototype.render=function(parent,next){
 this.parentDomNode=parent;
 this.computeAttributes();
 const doc=this.document,box=doc.createElement("section");
 parent.insertBefore(box,next);this.domNodes.push(box);
 if(!$tw.browser||doc!==document)return;
 const da=this.wiki.getTiddlerText("$:/language","").startsWith("$:/languages/da");
 const tr=(d,e)=>da?d:e;
 const message=doc.createElement("p");message.setAttribute("role","status");box.appendChild(message);
 const title=this.noteTitle=this.getAttribute("note",this.getVariable("currentTiddler"));
 const source=this.getAttribute("src","");
 const track=this.wiki.getTiddler(source);
 const path=track?track.fields._canonical_uri:source;
 const plain=!$tw.modules.titles[editor+"waveform-editor-widget.js"];
 if(plain&&!this.alone){
  message.textContent=tr("Installér AudioSuite og genåbn wikien.","Install AudioSuite and reopen the wiki.");return;
 }
 if(!title||title.startsWith("$:/")||!this.wiki.getTiddler(title)||title===source){
  message.textContent=tr("Vælg en eksisterende note til tidskoderne.","Choose an existing note for the timecodes.");return;
 }
 // Beside the wiki, or in the folder "files" of a wiki on a server.
 // A recording can also be kept inside the wiki, as an ordinary audio tiddler.
 // Another widget may hand over a file that the person has just chosen.
 // A file just sent, or fetched from Drive by TiddlyDock, is played from here.
 const uploads="$:/plugins/huwiki/file-uploads/safe.js",Uploads=path&&$tw.modules.titles[uploads]?require(uploads):null,sent=Uploads&&Uploads.held&&Uploads.held(path),fetcher=Uploads&&Uploads.fetcher&&Uploads.fetcher(track);
 if(fetcher){
  message.textContent=tr("Henter optagelsen fra Drev …","Getting the recording from Drive …");
  fetcher().then(()=>{if(message.isConnected)this.refreshSelf();},()=>{message.textContent=tr("Optagelsen kunne ikke hentes fra Drev. Genindlæs wikien, eller vælg filen under TiddlyDock.","The recording could not be fetched from Drive. Reload the wiki, or select the file under TiddlyDock.");});return;
 }
 const picked=sent||this.getAttribute("src","")===""&&this.parentWidget&&this.parentWidget.pickedFile;
 const inside=!!picked||!!(track&&!path&&/^(audio|video)\//.test(track.fields.type||"")&&track.fields.text);
 let name=sent?source:picked?picked.name:inside?source:"";
 if(!inside)try{name=decodeURIComponent((/^(?:\.\/)?(?:files\/)?([^\/]+)$/.exec(String(path))||[])[1]||"");}catch(e){}
 if(!inside&&(!/^(\.\/|files\/)/.test(String(path))||!name||/[\\/\x00-\x1f?#]/.test(name)||!/\.(mp3|wav|m4a|ogg|webm|flac|aac|mp4|m4v|mov)$/i.test(name))){
  message.textContent=tr("Brug en lydfil ved siden af wikien, fx ./fil.mp3.","Use an audio file beside the wiki, e.g. ./file.mp3.");return;
 }
 if(!inside&&(window.tiddlyDockState||window.tiddlyDockMedia||window.__TIDDLYDOCK_CONTEXT__||window.tiddlyDockMediaUpload)){
  message.textContent=tr("Åbn den lokale wiki og lydfilen i samme mappe. Redigering fra Drev kræver en forbindelse til TiddlyDock.","Open the local wiki and audio in the same folder. Drive editing needs a TiddlyDock connection.");return;
 }
 if(picked)this.localUrl=URL.createObjectURL(picked);
 else if(inside){
  try{
   const data=atob(track.fields.text.replace(/\s+/g,"")),bytes=new Uint8Array(data.length);
   for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
   this.localUrl=URL.createObjectURL(new Blob([bytes],{type:track.fields.type}));
  }catch(e){message.textContent=tr("Lyden i wikien kan ikke læses: ","The audio in the wiki cannot be read: ")+name;return;}
 }
 const url=inside?{href:this.localUrl,protocol:"inside:"}:new URL(path,location.href);
 if(!inside&&(!["file:","http:","https:"].includes(url.protocol)||url.origin!==location.origin))return;
 const video=picked?/^video\//.test(picked.type)||/\.(mp4|m4v|mov)$/i.test(name):inside?/^video\//.test(track.fields.type):!!track&&/^video\//.test(track.fields.type||"")||/\.(mp4|m4v|mov)$/i.test(name);
 const player=doc.createElement(video?"video":"audio");this.player=player;player.playsInline=true;
 player.controls=true;player.preload="metadata";player.src=url.href;box.appendChild(player);
 player.addEventListener("error",()=>{
  if(this.player!==player)return;
  message.textContent=this.localUrl?tr("Browseren kan ikke afspille filen. Prøv fx en MP3.","The browser cannot play this file. Try an MP3, for example."):
   tr("Lydfilen blev ikke fundet, eller den kan ikke afspilles: ","The audio file was not found or cannot be played: ")+name;
 });
 const region=doc.createElement("div");box.appendChild(region);
 // Without AudioSuite there is a player and no waveform editor. AudioSuite ABC
 // reads the sound itself then.
 const mount=src=>{
  if(plain){this.plain=true;return;}
  const attr=value=>({type:"string",value});
  const field=key=>({type:"indirect",textReference:title+"!!"+key});
  const child=this.makeChildWidget({type:"waveform-editor",attributes:{
   "audio-source":attr(src),tiddler:attr(title),width:attr(String(Math.min(600,region.clientWidth||600))),startTime:field("start-seconds"),endTime:field("end-seconds")
  },children:[]});
  // Without an end time in the note, both handles would sit on top of each
  // other at zero. Show the full recording. Nothing is saved until it is edited.
  const get=child.getAttribute,view=child._applyDefaultView;
  child.getAttribute=function(key,fallback){
   const value=get.call(this,key,fallback);
   return key==="endTime"&&!Number(value)&&this.duration>0?String(Math.floor(this.duration*1000)/1000):value;
  };
  child._applyDefaultView=function(){
   if(!this.attrEndTime)this.attrEndTime=Number(this.getAttribute("endTime","0"))||0;
   return view.call(this);
  };
  // One sound at a time.
  const playRegion=child._playRegion;
  child._playRegion=function(){player.pause();return playRegion.call(this);};
  player.addEventListener("play",()=>child._stopRegion());
  this.editor=child;
  this.children=[child];child.render(region,null);
  // The original draws 600 px wide. Follow narrower screens and rotation.
  for(const el of [child.domNode,child.canvas,child._minimap])el.style.maxWidth="100%";
  const speech="$:/plugins/huwiki/audio-speech-trial/speech.js";
  if(this.getAttribute("speech")==="yes"&&$tw.modules.titles[speech]){
   require(speech).install({box,child,wiki:this.wiki,title,tr});
  }
  if(da){
   translate(region);
   this.observer=new MutationObserver(()=>translate(region));
   this.observer.observe(region,{childList:true,subtree:true});
  }
 };
 if(url.protocol!=="file:"){mount(url.href);return;}
 // A local audio element can play a sibling file. Reading bytes for Web Audio
 // in a file:// wiki needs a separate user action in ordinary Chrome.
 const label=doc.createElement("label"),input=doc.createElement("input");
 label.textContent=tr("Vis bølgeform. Vælg ","Show waveform. Choose ")+name;
 input.type="file";input.accept="audio/*,video/*";label.appendChild(input);box.insertBefore(label,region);
 input.onchange=()=>{
  const file=input.files[0];if(!file)return;
  // macOS can report "å" as two characters where the note has one.
  if(file.name.normalize("NFC")!==name.normalize("NFC")){message.textContent=tr("Vælg den angivne fil.","Choose the named file.");input.value="";return;}
  message.textContent="";label.hidden=true;this.chosen=file;input.disabled=true;
  this.localUrl=URL.createObjectURL(file);
  player.pause();player.src=this.localUrl;
  mount(this.localUrl);
 };
};
LocalAudio.prototype.refresh=function(changed){
 const attrs=this.computeAttributes();
 if(attrs.src||attrs.speech||attrs.note||(!this.player&&changed[this.noteTitle])||changed["$:/language"]||changed[this.getAttribute("src")]){
  this.refreshSelf();return true;
 }
 return this.refreshChildren(changed);
};
// TiddlyWiki 5.4 calls onDestroy, also when a surrounding tiddler is closed.
LocalAudio.prototype.onDestroy=function(){
 this.observer?.disconnect();this.observer=null;
 if(this.player){this.player.pause();this.player.removeAttribute("src");this.player.load();this.player=null;}
 if(this.editor){this.editor.removeChildDomNodes();this.editor=null;}
 if(this.localUrl){
  URL.revokeObjectURL(this.localUrl);
  if($tw.modules.titles[editor+"audio-cache.js"])delete require(editor+"audio-cache.js").waveformCache[this.localUrl];
  this.localUrl=null;
 }
};
exports["forge-audio"]=LocalAudio;
})();
