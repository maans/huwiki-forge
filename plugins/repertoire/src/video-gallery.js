/*\
title: $:/plugins/huwiki/repertoire/video-gallery.js
type: application/javascript
module-type: widget
\*/
"use strict";
var Widget=require("$:/core/modules/widgets/widget.js").widget;
var model=require("$:/plugins/huwiki/repertoire/model.js");
var Playback=require("$:/plugins/huwiki/abc/playback.js");
var Sound=require("$:/plugins/huwiki/repertoire/retro-sound.js"),Media=require("$:/plugins/huwiki/repertoire/drive-media.js"),DriveFile=model.driveFile;
function catalogue(wiki){
 var result=[];
 model.songs(wiki).forEach(function(t){
  var title=t.fields.title;
  model.driveVideos(wiki,t).forEach(function(clip){result.push({title:title,id:clip.id,src:model.driveVideoURL(clip,true),label:clip.galleryLabel||clip.label||"Video",duration:clip.durationSeconds,aspect:model.videoAspect(clip.aspect),poster:clip.posterTiddler||"",mp4:model.validDriveId(clip.mp4Id)?clip.mp4Id:clip.id,key:model.validDriveId(clip.mp4Id)?clip.mp4ResourceKey||"":clip.resourceKey||""});});

  // Films that are tiddlers: the tune's own recording, and those tagged with its title
  var own=model.recording(wiki,title),seen=Object.create(null),films=model.taggedMedia(wiki,title,"video");
  if(own&&own.mediaType==="video"&&!own.mp4Id)films.unshift({kind:own.kind,src:own.src,file:own.file||"",label:own.title&&own.title!==title?own.title:"Video"});
  films.forEach(function(film){if(seen[film.src])return;seen[film.src]=true;
   result.push({title:title,id:"",src:film.src,label:film.label,duration:"",aspect:"16/9",poster:"",mp4:"",key:"",film:true,frame:film.kind==="drive",file:film.file});});
 });
 return result;
}
function duration(n){if(n===null||n===undefined||n===""||!isFinite(Number(n)))return "";n=Math.round(Number(n));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");}
function Gallery(parseTreeNode,options){this.initialise(parseTreeNode,options);}
Gallery.prototype=new Widget();
Gallery.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();this.execute();
 var self=this,d=this.document,w=this.wiki,entries=catalogue(w);
 this.signature=JSON.stringify(entries);
 var root=d.createElement("section");root.className="huwrep-media-video-list";parent.insertBefore(root,next);this.domNodes.push(root);
 function el(tag,cls,text,host){var n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;if(host)host.appendChild(n);return n;}
 var switchbar=el("div","huwrep-media-tv-switchbar",undefined,root);Sound.control(d,switchbar);
 root.classList.add("huwrep-media-video-gallery");
 var grid=el("div","huwrep-media-video-tiles",undefined,root),active=null,win=d.defaultView||{};
 var cards=[],released=false,pickerOpen=false,offered=false,busy=0,generation=0;
 var cache={has:function(id){return Media.has(win,id);},get:function(id){return Media.get(win,id);}};
 var prep=el("div","huwrep-media-video-prep","",root);root.insertBefore(prep,grid);
 var prepText=el("p","","",prep);prepText.setAttribute("role","status");
 var grant=el("button","huwrep-media-tv-expand","Giv adgang til videoer",prep);grant.type="button";grant.hidden=true;
 var retry=el("button","huwrep-media-tv-expand","Prøv igen",prep);retry.type="button";retry.hidden=true;
 function available(){return Media.available(win);}
 // Fetched as a file: an MP4 with a Drive id, or a file tiddler in TiddlyDock
 function remote(c){return !!(c.via||c.entry.mp4);}
 function can(c){return c.via||available();}
 function has(c){return c.via?!!DriveFile.ready(w,c.entry.file):cache.has(c.entry.mp4);}
 function updatePrep(){
  if(released)return;
  var list=cards.filter(remote);
  var ready=list.filter(has).length,missing=list.filter(function(c){return c.state==="grant";}).length,errors=list.filter(function(c){return c.state==="error";}).length;
  list.forEach(function(c){
   if(!c.indicator)return;
   var cachedNow=has(c);
   c.indicator.textContent=cachedNow?"Klar":({queued:"Venter",loading:"Henter …",grant:"Adgang?",error:"Hentefejl",external:"Drev",ready:"Hent ved klik",click:"Hent ved klik"}[c.state]||"");
   c.indicator.setAttribute("data-state",cachedNow?"ready":c.state);
  });
  var pending=list.some(function(c){return c.state==="loading"||c.state==="queued";});
  prepText.textContent=list.length?(ready+" af "+list.length+" videoer klar til direkte afspilning"+(pending?" · Klargør i baggrunden …":"")+(!list.every(can)?" · Direkte afspilning kræver TiddlyDock":"")+(missing?" · "+missing+" mangler adgang":"")+(errors?" · "+errors+" hentefejl":"")+(list.some(function(c){return c.state==="external";})?" · Store eller andre formater via Drev":"")+(entries.length>list.length?" · "+(entries.length-list.length)+" originaler via Drev":"")):"";
  prep.hidden=!list.length;grant.hidden=!missing||!available();grant.textContent="Giv adgang til "+missing+" videoer";grant.disabled=pickerOpen;retry.hidden=!errors;
  if(missing&&!pending&&!offered&&!pickerOpen&&available())openPicker();
 }
 function fetchClip(card){
  var id=card.entry.mp4;
  if(card.via){
   if(card.request)return card.request;
   card.state="loading";updatePrep();
   card.request=DriveFile.load(win,w,card.entry.file).then(function(blob){card.state="ready";return blob;},function(e){card.state="error";throw e;}).finally(function(){card.request=null;updatePrep();});
   return card.request;
  }
  if(cache.has(id)){card.state="ready";updatePrep();return Promise.resolve(cache.get(id));}
  if(card.request)return card.request;
  if(!available())return Promise.reject(Error("Direkte video kræver TiddlyDock"));
  card.state="loading";updatePrep();
  card.request=Media.fetchVideo(win,id,card.entry.key).then(function(blob){card.state="ready";return blob;}).catch(function(e){card.state=e.grant?"grant":e.external?"external":"error";throw e;}).finally(function(){card.request=null;updatePrep();});
  return card.request;
 }
 function pump(){
  if(released)return;
  while(busy<2){
   var c=cards.filter(function(x){return x.state==="queued"&&can(x);}).sort(function(a,b){return Number(a.entry.duration)-Number(b.entry.duration);})[0];
   if(!c){updatePrep();return;}
   busy++;fetchClip(c).catch(function(){}).finally(function(){busy--;pump();});
  }
 }
 function openPicker(){
  if(released||pickerOpen||!available())return;
  var ids=cards.filter(function(c){return c.state==="grant";}).map(function(c){return c.entry.mp4;});if(!ids.length)return;
  offered=true;pickerOpen=true;updatePrep();
  Media.pick(win,d,ids,"video/mp4","Vælg manglende videoer").then(function(picked){
   pickerOpen=false;if(released)return;
   cards.forEach(function(card){if(picked.indexOf(card.entry.mp4)>=0&&card.state==="grant")card.state="queued";});pump();updatePrep();
  }).catch(function(){pickerOpen=false;updatePrep();});
 }
 grant.addEventListener("click",openPicker);retry.addEventListener("click",function(){cards.forEach(function(c){if(c.state==="error")c.state="queued";});pump();});
 var owner={huwikiStop:function(){closePlayer(false);}};Playback.register(owner);
 function closePlayer(focus){
  if(!active)return;
  var old=active;active=null;generation++;
  if(old.observer){old.observer.disconnect();old.observer=null;}
  if(old.resize&&win.removeEventListener)win.removeEventListener("resize",old.resize);
  old.resize=null;old.iframe=null;
  if(old.video){old.video.pause();old.video.removeAttribute("src");old.video=null;}old.primed=false;old.wait=null;
  if(old.url){win.URL.revokeObjectURL(old.url);old.url=null;}
  old.slot.textContent="";old.slot.hidden=true;old.poster.hidden=false;
  old.node.classList.remove("huwrep-media-tv-expanded");old.expand.hidden=true;old.expand.textContent="Større visning";old.expand.setAttribute("aria-expanded","false");
  old.node.classList.remove("huwrep-media-video-current");old.poster.setAttribute("aria-expanded","false");old.close.textContent="Tænd";old.close.setAttribute("aria-pressed","false");
  if(focus)old.close.focus();
 }
 // Drive's own player may lay out a fixed-width control bar even in a very
 // narrow iframe. Give it a sufficiently wide logical viewport, then scale
 // the *entire* viewport into the portrait TV instead of cropping the player.
 function fitPlayer(card){
  if(active!==card||!card.iframe)return;
  var width=card.slot.clientWidth,height=card.slot.clientHeight;
  if(!width||!height)return;
  var logicalWidth=Math.max(width,480),scale=width/logicalWidth;
  var logicalHeight=height/scale,style=card.iframe.style;
  style.setProperty("width",logicalWidth+"px","important");
  style.setProperty("height",logicalHeight+"px","important");
  style.transform="scale("+scale+")";
 }
 function openPlayer(card){
  Sound.click(d,"start");closePlayer(false);Playback.start(owner);
  card.poster.hidden=true;card.slot.hidden=false;card.node.classList.add("huwrep-media-video-current");card.close.textContent="Sluk";card.close.setAttribute("aria-pressed","true");
  card.poster.setAttribute("aria-expanded","true");
  active=card;card.expand.hidden=false;var run=++generation;
  if(card.entry.film&&!card.via&&!card.entry.frame){
   // An ordinary address, or a film inside the wiki
   var direct=el("video","huwrep-media-video-native",undefined,card.slot);card.video=direct;direct.playsInline=true;direct.setAttribute("playsinline","");direct.controls=true;shape(card,direct);
   direct.addEventListener("error",function(){if(active===card&&card.video===direct)sorry(card,"Videoen kunne ikke afspilles.");});
   direct.src=card.entry.src;var going=direct.play();if(going&&going.catch)going.catch(function(){});
   return;
  }
  if(card.via||card.entry.mp4&&available()&&card.state!=="external"){
   function createVideo(){
    var video=el("video","huwrep-media-video-native",undefined,card.slot);card.video=video;
    video.playsInline=true;video.setAttribute("playsinline","");video.preload="auto";if(card.via)shape(card,video);
    return video;
   }
   function start(blob){
    if(active!==card||released||run!==generation)return;
    var video=card.video||createVideo();
    if(card.wait){card.wait.remove();card.wait=null;}
    if(card.primed){video.pause();card.primed=false;video.loop=false;video.style.opacity="";}
    video.controls=true;
    if(card.thumb&&!card.thumb.hidden&&card.thumb.src)video.poster=card.thumb.src;
    card.url=win.URL.createObjectURL(blob);video.src=card.url;
    video.addEventListener("error",function(){if(active===card&&run===generation){video.pause();win.URL.revokeObjectURL(card.url);card.url=null;card.video=null;card.slot.textContent="";fallback(card);}});
    var play=video.play();if(play&&play.catch)play.catch(function(){});
   }
   if(has(card)){start(card.via?DriveFile.ready(w,card.entry.file):cache.get(card.entry.mp4));return;}
   // Start a silent, inline video on the actual tap, so WebKit has a
   // user-activated media element to reuse when the background request ends.
   var primer=createVideo();card.primed=true;primer.loop=true;primer.controls=false;primer.style.opacity="0";
   primer.src=Media.primerSource;
   var unlocked=primer.play();if(unlocked&&unlocked.catch)unlocked.catch(function(){});
   card.wait=el("div","huwrep-media-video-wait","Henter video …",card.slot);
   fetchClip(card).then(start).catch(function(){if(active===card&&run===generation){primer.pause();card.video=null;card.primed=false;card.wait=null;card.slot.textContent="";fallback(card);}});
   return;
  }
  fallback(card);
 }
 // The set takes the shape of the film.
 function shape(card,video){video.addEventListener("loadedmetadata",function(){if(!video.loop&&video.videoWidth&&video.videoHeight)card.poster.parentNode.style.aspectRatio=video.videoWidth+"/"+video.videoHeight;});}
 function sorry(card,text){if(active!==card)return;card.video=null;card.slot.textContent="";el("div","huwrep-media-video-wait",text,card.slot).setAttribute("role","status");}
 function fallback(card){
  if(active!==card)return;
  if(card.entry.film&&!card.entry.frame){sorry(card,DriveFile.why());return;}
  var iframe=el("iframe","huwrep-media-video-iframe",undefined,card.slot);iframe.title=card.entry.title+" – "+card.entry.label;
  iframe.src=card.entry.src;iframe.setAttribute("allow","autoplay; fullscreen");iframe.setAttribute("allowfullscreen","true");iframe.setAttribute("loading","eager");
  card.iframe=iframe;
  card.resize=function(){fitPlayer(card);};
  if(typeof win.ResizeObserver==="function"){card.observer=new win.ResizeObserver(card.resize);card.observer.observe(card.slot);}
  else if(win.addEventListener)win.addEventListener("resize",card.resize);
  fitPlayer(card);
 }
 entries.forEach(function(entry){
  var node=el("article","huwrep-media-video-tile",undefined,grid);
  var title=el("a","huwrep-media-video-title",entry.title,node);title.href="#"+encodeURIComponent(entry.title);
  title.addEventListener("click",function(event){if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();self.dispatchEvent({type:"tm-navigate",navigateTo:entry.title,navigateFromTitle:self.getVariable("currentTiddler"),navigateFromNode:title});});
  var meta=el("div","huwrep-media-video-meta",undefined,node);el("span","",entry.label,meta);el("time","",duration(entry.duration),meta);
  var cabinet=el("div","huwrep-media-tv-cabinet",undefined,node);
  var bezel=el("div","huwrep-media-tv-bezel",undefined,cabinet);
  var frame=el("div","huwrep-media-video-portrait",undefined,bezel);frame.style.aspectRatio=entry.aspect;
  var poster=el("button","huwrep-media-video-poster",undefined,frame);poster.type="button";poster.setAttribute("aria-expanded","false");poster.setAttribute("aria-label","Åbn video: "+entry.title+" – "+entry.label);
  var p=entry.poster&&w.getTiddler(entry.poster);
  var img=el("img","huwrep-media-video-thumb",undefined,poster);img.alt="";img.loading="lazy";
  if(p&&p.fields&&p.fields.type==="image/jpeg")img.src="data:image/jpeg;base64,"+p.fields.text;else img.hidden=true;
  img.addEventListener("error",function(){img.hidden=true;});
  el("span","huwrep-media-video-play","▶",poster);el("span","huwrep-media-video-posterlabel","Vis video",poster);
  var slot=el("div","huwrep-media-video-slot",undefined,frame);slot.hidden=true;
  if(!img.hidden&&img.src)slot.style.backgroundImage="url("+JSON.stringify(img.src)+")";
  var console=el("div","huwrep-media-tv-console",undefined,cabinet);
  var vents=el("div","huwrep-media-tv-vents",undefined,console);vents.setAttribute("aria-hidden","true");
  var close=el("button","huwrep-media-video-close","Tænd",console);close.type="button";close.setAttribute("aria-pressed","false");close.setAttribute("aria-label","Tænd eller sluk "+entry.title+" – "+entry.label);
  var expand=el("button","huwrep-media-tv-expand","Større visning",cabinet);expand.type="button";expand.hidden=true;expand.setAttribute("aria-expanded","false");
  var card={entry:entry,node:node,poster:poster,thumb:img,slot:slot,close:close,expand:expand,via:!!entry.file&&DriveFile.uses(win,w,entry.file),indicator:entry.mp4||entry.file&&DriveFile.uses(win,w,entry.file)?el("span","huwrep-media-video-ready","",meta):null};
  card.state=card.via?(DriveFile.eager(w,entry.file)?"queued":"click"):entry.mp4?(cache.has(entry.mp4)?"ready":"queued"):"original";cards.push(card);
  expand.addEventListener("click",function(){
   if(active!==card)return;
   var expanded=node.classList.toggle("huwrep-media-tv-expanded");
   expand.textContent=expanded?"Mindre visning":"Større visning";expand.setAttribute("aria-expanded",String(expanded));
   fitPlayer(card);
   if(expanded&&typeof node.scrollIntoView==="function")node.scrollIntoView({block:"nearest",behavior:"auto"});
  });
  poster.addEventListener("click",function(){openPlayer(card);});close.addEventListener("click",function(){if(active===card){Sound.click(d,"stop");closePlayer(true);}else{openPlayer(card);}});
 });
 if(!entries.length)el("p","","Ingen øvevideoer endnu. Giv en video numrets titel som tag, så kommer den her.",grid);
 updatePrep();pump();
 this.release=function(){released=true;closePlayer(false);Playback.unregister(owner);};
};
Gallery.prototype.refresh=function(changed){if(Object.keys(changed||{}).some(function(k){return k.indexOf("$:/")!==0;})&&JSON.stringify(catalogue(this.wiki))!==this.signature){this.refreshSelf();return true;}return false;};
Gallery.prototype.onDestroy=function(){if(this.release){this.release();this.release=null;}};
exports["huwiki-repertoire-video-gallery"]=Gallery;
exports.catalogue=catalogue;
