/*\
title: $:/plugins/huwiki/repertoire/jukebox.js
type: application/javascript
module-type: widget
\*/
"use strict";
var Widget=require("$:/core/modules/widgets/widget.js").widget;
var model=require("$:/plugins/huwiki/repertoire/model.js");
var Playback=require("$:/plugins/huwiki/abc/playback.js");
var Sound=require("$:/plugins/huwiki/repertoire/retro-sound.js"),DriveFile=model.driveFile;
function catalogue(wiki){
 return model.songs(wiki).filter(function(t){var f=t.fields,tags=f.tags||[];return f["repertoire-kind"]==="piece"||tags.indexOf("RepertoireMelodi")>=0||(!/^audio\//.test(f.type||"")&&f["attachment-kind"]!=="audio");}).map(function(t){var title=t.fields.title;
  var recording=model.recording(wiki,title),tagged=model.taggedMedia(wiki,title,"audio");
  if(!recording||!(recording.kind==="audio"||recording.kind==="drive")||!recording.src)recording=null;
  if(!recording&&!tagged.length)return null;
  var versions=[],seen=Object.create(null);
  function add(track){if(!track.src||seen[track.src])return;seen[track.src]=true;versions.push(track);}
  if(recording)add({kind:recording.kind,file:recording.file||"",src:recording.src,id:recording.id,localSrc:recording.localSrc,label:recording.kind==="audio"?(recording.title||"Primær optagelse"):"Primær optagelse"});
  tagged.forEach(function(v){add({kind:v.kind,file:v.file,src:v.src,id:v.id,label:v.label});});
  (recording&&recording.versions||[]).forEach(function(v){
   var match=/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)\/view(\?resourcekey=[A-Za-z0-9_-]+)?$/i.exec(v.url||"");
   if(match)add({kind:"drive",id:match[1],src:"https://drive.google.com/file/d/"+match[1]+"/preview"+(match[2]||""),label:v.title||"Anden optagelse"});
  });
  return {title:title,versions:versions};
 }).filter(Boolean);
}
function Gallery(parseTreeNode,options){this.initialise(parseTreeNode,options);}
Gallery.prototype=new Widget();
Gallery.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();this.execute();
 var self=this,d=this.document,w=this.wiki,entries=catalogue(w);
 this.catalogueSignature=JSON.stringify(entries);
 var root=d.createElement("section");root.className="huwrep-media-audio-list huwrep-media-audio-gallery";parent.insertBefore(root,next);this.domNodes.push(root);
 function el(tag,cls,text,host){var n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;if(host)host.appendChild(n);return n;}
 var crown=el("div","huwrep-media-juke-crown",undefined,root);
 var brand=el("div","huwrep-media-juke-brand",undefined,crown);el("span","huwrep-media-juke-star","✦",brand);el("strong","","JUKEBOX",brand);el("span","huwrep-media-juke-star","✦",brand);
 el("p","huwrep-media-juke-band","Repertoire",crown);
 var deck=el("div","huwrep-media-juke-deck",undefined,crown);
 var window=el("div","huwrep-media-juke-window",undefined,deck);window.setAttribute("aria-hidden","true");
 var platter=el("div","huwrep-media-juke-platter",undefined,window);
 var disc=el("div","huwrep-media-juke-disc",undefined,platter);el("span","huwrep-media-juke-disc-label","♫",disc);el("div","huwrep-media-juke-arm",undefined,window);
 var display=el("div","huwrep-media-juke-display",undefined,deck);
 var state=el("span","huwrep-media-juke-state","Vælg en plade",display);state.setAttribute("role","status");
 var currentTitle=el("strong","huwrep-media-juke-now","Repertoirets optagelser",display);
 var currentVersion=el("span","huwrep-media-juke-version","Tryk på et nummer nedenfor",display);
 var slot=el("div","huwrep-media-audio-player huwrep-media-juke-player",undefined,display);slot.hidden=true;
 var close=el("button","huwrep-media-juke-stop","■ Stop",display);close.type="button";close.disabled=true;
 var fx=el("div","huwrep-media-juke-fx",undefined,crown);Sound.control(d,fx);
 var prep=el("div","huwrep-media-juke-prep",undefined,root);
 var prepText=el("p","huwrep-media-juke-prep-text","Klargør pladerne …",prep);prepText.setAttribute("role","status");
 var progress=el("progress","huwrep-media-juke-progress",undefined,prep);
 var grant=el("button","huwrep-media-juke-grant","Giv adgang til manglende lydfiler",prep);grant.type="button";grant.hidden=true;
 var grantHint=el("p","huwrep-media-juke-prep-hint","Filvælgeren viser kun manglende lydfiler fra jukeboxen. Vælg dem samlet.",prep);grantHint.hidden=true;
 var retry=el("button","huwrep-media-juke-grant","Prøv hentning igen",prep);retry.type="button";retry.hidden=true;
 var pickerMessage=el("p","huwrep-media-juke-prep-hint","",prep);pickerMessage.setAttribute("role","status");pickerMessage.hidden=true;
 var controls=el("div","huwrep-media-home-search huwrep-media-audio-search",undefined,root);
 var label=el("label","huwrep-media-home-searchbox",undefined,controls);el("span","","Find en plade",label);
 var search=el("input","huwrep-media-home-input",undefined,label);search.type="search";search.placeholder="Søg på nummer eller version…";search.value=this.query||"";
 var reset=el("button","huwrep-media-home-reset","Nulstil",controls);reset.type="button";
 var count=el("p","huwrep-media-audio-count","",root);count.setAttribute("aria-live","polite");
 var list=el("div","huwrep-media-audio-rows",undefined,root),empty=el("p","huwrep-media-audio-empty","Ingen optagelser matcher søgningen.",root);empty.hidden=true;
 var rows=[],active=null,number=0,planned=0,win=d.defaultView||{},tracks=[],released=false,poll=null,workers=0;
 
 function directAvailable(){return typeof win.tiddlyDockReadAudio==="function"&&win.URL&&typeof win.URL.createObjectURL==="function";}
 // A file tiddler that TiddlyDock fetches
 function can(track){return track.via||directAvailable();}
 function remote(track){return track.via||track.kind==="drive";}
 function cached(track){try{if(track.via)return DriveFile.ready(w,track.file);return track.blob||(typeof win.tiddlyDockCachedAudio==="function"&&win.tiddlyDockCachedAudio(track.id));}catch(ignore){return null;}}
 var pickerOpen=false,pickerReady=null,remembered=null;
 function canPick(){return !!(win.google&&win.google.script&&win.google.script.run);}
 function selectionKey(){var media=win.tiddlyDockMedia;return media&&media.scope?"huwrep-media-jukebox:selected:"+media.scope:null;}
 function rememberedIds(){
  if(remembered)return remembered;
  var key=selectionKey();if(!key)return new Set();
  try{var ids=JSON.parse(win.localStorage.getItem(key)||"[]");remembered=new Set(Array.isArray(ids)?ids:[]);}catch(ignore){remembered=new Set();}
  return remembered;
 }
 function remember(ids){
  var key=selectionKey(),set=rememberedIds();ids.forEach(function(id){set.add(id);});
  if(key)try{win.localStorage.setItem(key,JSON.stringify(Array.from(set)));}catch(ignore){}
 }
 function missingTracks(){
  return tracks.filter(function(t){return t.kind==="drive"&&!t.via&&t.prep==="failed"&&t.needsGrant&&!cached(t);});
 }
 function loadPicker(){
  if(win.google&&win.google.picker)return Promise.resolve();
  if(pickerReady)return pickerReady;
  pickerReady=new Promise(function(resolve,reject){
   function loaded(){win.gapi.load("picker",{callback:resolve,onerror:function(){reject(Error("Filvælger kunne ikke indlæses"));},timeout:10000,ontimeout:function(){reject(Error("Filvælgeren svarer ikke"));}});}
   if(win.gapi){loaded();return;}
   var script=d.createElement("script");script.src="https://apis.google.com/js/api.js";
   script.onload=loaded;script.onerror=function(){reject(Error("Filvælger kunne ikke indlæses"));};d.head.appendChild(script);
  }).catch(function(e){pickerReady=null;throw e;});
  return pickerReady;
 }
 function pickerNotice(message){pickerMessage.hidden=!message;pickerMessage.textContent=message||"";}
 function openPicker(){
  if(released||pickerOpen||!canPick())return;
  var missing=missingTracks(),ids=Array.from(new Set(missing.map(function(t){return t.id;})));
  if(!ids.length)return;
  pickerOpen=true;win.__huwrepJukeboxPickerOffered=true;pickerNotice("Åbner filvælger for "+ids.length+" manglende lydfiler …");updatePrep();
  // Same TiddlyDock server endpoint and drive.file grant as the toolbar.
  // The returned token is handed only to Google's Picker; never persisted.
  Promise.all([loadPicker(),new Promise(function(resolve,reject){win.google.script.run.withSuccessHandler(resolve).withFailureHandler(reject).dockPickerConfig();})]).then(function(results){
   if(released){pickerOpen=false;return;}
   var config=results[1],api=win.google.picker,view=new api.DocsView(api.ViewId.DOCS);
   view.setMimeTypes("audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/aac,audio/ogg,audio/flac,audio/aiff,audio/x-aiff").setMode(api.DocsViewMode.LIST).setFileIds(ids.join(","));
   var builder=new api.PickerBuilder().setSize(Math.max(240,Math.min(900,(win.innerWidth||900)-24)),Math.max(240,Math.min(650,(win.innerHeight||650)-24)))
    .setTitle("Vælg manglende jukebox-optagelser").addView(view).enableFeature(api.Feature.MULTISELECT_ENABLED)
    .setAppId(config.projectNumber).setDeveloperKey(config.apiKey).setOAuthToken(config.oauthToken)
    .setOrigin((win.google.script.host&&win.google.script.host.origin)||win.location.origin)
    .setCallback(function(result){
     if(result.action!==api.Action.PICKED&&result.action!==api.Action.CANCEL)return;
     pickerOpen=false;if(released)return;
     if(result.action===api.Action.PICKED){
      var picked=(result[api.Response.DOCUMENTS]||[]).map(function(file){return file[api.Document.ID];}).filter(function(id){return ids.indexOf(id)>=0;});
      remember(picked);tracks.forEach(function(t){if(picked.indexOf(t.id)>=0&&!cached(t)){t.prep="queued";t.needsGrant=false;t.error="";t.attempts=0;}});
      pickerNotice(picked.length?"Klargør de valgte lydfiler …":"Ingen relevante lydfiler valgt.");pump();
     }else pickerNotice("");
     updatePrep();
    });
   builder.build().setVisible(true);
  }).catch(function(error){pickerOpen=false;if(!released){pickerNotice("Filvælgeren kunne ikke åbnes. Prøv igen.");updatePrep();}});
 }
 function updatePrep(){
  if(released)return;
  var ready=0,waiting=0,large=0,drivePending=0,accessFailures=0,otherFailures=0;
  tracks.forEach(function(track){
   if(remote(track)&&cached(track)){track.prep="ready";track.needsGrant=false;}
   if(track.prep==="ready")ready++;
   else if(track.prep==="large")large++;
   else if(track.prep==="failed"){if(track.needsGrant)accessFailures++;else otherFailures++;}
   else {waiting++;if(remote(track)&&(track.prep==="loading"||track.prep==="queued"))drivePending++;}
   var words={ready:"Klar",large:"Drev",failed:track.needsGrant?"Mangler adgang":"Hentefejl",loading:"Henter",queued:"Venter",external:"Drev",direct:"Direkte",click:"Hent ved klik"};
   track.indicator.textContent=words[track.prep]||"";
   track.indicator.className="huwrep-media-juke-ready huwrep-media-juke-ready-"+track.prep;
   track.indicator.title=track.prep==="large"?"Originalen overstiger TiddlyDocks grænse på 20 MB":track.prep==="failed"?(track.error||"Kunne ikke hentes direkte"):"";
  });
  progress.max=tracks.length||1;progress.value=ready;
  var can=directAvailable()||!tracks.some(function(t){return t.kind==="drive"&&!t.via;});
  var message=ready+" af "+tracks.length+" plader klar til direkte afspilning"+(drivePending&&can?" · klargør i baggrunden …":"")+(large?" · "+large+" store originaler via Drev":"")+(accessFailures?" · "+accessFailures+" mangler adgang":"")+(otherFailures?" · "+otherFailures+" hentefejl":"")+(!can?" · Direkte klargøring kræver TiddlyDock":"");
  if(prepText.textContent!==message)prepText.textContent=message;
  grant.textContent="Giv adgang til "+accessFailures+" lydfiler";
  grant.hidden=!can||!canPick()||!accessFailures;grantHint.hidden=grant.hidden;
  grant.disabled=pickerOpen;retry.hidden=!otherFailures;
  if(!accessFailures&&!otherFailures&&!drivePending&&!pickerOpen)pickerNotice("");
  // Wait until all Drive requests finish to show the *complete* missing set.
  // A transient download error never triggers authorization.
  if(can&&canPick()&&!pickerOpen&&!drivePending&&accessFailures&&!win.__huwrepJukeboxPickerOffered)openPicker();
 }
 function fetchTrack(track){
  var value=cached(track);
  if(value){track.prep="ready";updatePrep();return Promise.resolve(value);}
  if(track.request)return track.request;
  if(!can(track)||track.prep==="large")return Promise.reject(Error("Direkte lyd er ikke tilgængelig"));
  track.prep="loading";track.attempts=(track.attempts||0)+1;updatePrep();
  var req;
  try{req=track.via?DriveFile.load(win,w,track.file):win.tiddlyDockReadAudio(track.id);}catch(error){req=Promise.reject(error);}
  track.request=Promise.resolve(req).then(function(blob){if(!track.via)track.blob=blob;track.prep="ready";track.needsGrant=false;track.error="";return blob;},function(error){track.error=String(error&&error.message||error).slice(0,240);track.prep=/20\s*MB|for stor|too large|size limit/i.test(track.error)?"large":"failed";track.needsGrant=!track.via&&track.prep==="failed"&&/adgang|permission|403|404|picker|denied|forbidden/i.test(track.error);track.retryAt=Date.now()+2500;throw error;});
  track.request.then(function(){track.request=null;updatePrep();},function(){track.request=null;updatePrep();});
  return track.request;
 }
 function pump(){
  if(released)return;
  while(workers<2){
   var prior=rememberedIds();var next=tracks.filter(function(t){return remote(t)&&can(t)&&t.prep==="queued";});
   var track=next.find(function(t){return prior.has(t.id);})||next.find(function(t){return t.primary;})||next[0];
   if(!track)break;
   workers++;
   fetchTrack(track).then(done,done);
  }
  function done(){workers--;updatePrep();pump();}
 }
 grant.addEventListener("click",openPicker);
 retry.addEventListener("click",function(){
  tracks.forEach(function(t){if(t.prep==="failed"&&!t.needsGrant){t.prep="queued";t.attempts=0;}});
  pump();updatePrep();
 });
 function watch(){
  if(released)return;
  tracks.forEach(function(track){
   if(!can(track))return;
   if(track.prep==="external")track.prep="queued";
   if(track.prep==="failed"&&!track.needsGrant&&track.attempts<2&&Date.now()>=track.retryAt)track.prep="queued";
  });
  updatePrep();pump();
 }

 var owner={huwikiStop:function(){closePlayer();applySearch();}};Playback.register(owner);
 function applySearch(){
  var query=String(search.value||"").trim().toLocaleLowerCase();self.query=search.value;
  var found=0,tracks=0;
  rows.forEach(function(r){var matches=!query||r.search.indexOf(query)>=0;if(matches){found++;tracks+=r.entry.versions.length;}r.node.hidden=!matches&&(!active||active.row!==r);});
  count.textContent=found+" af "+entries.length+" numre · "+tracks+" optagelser";
  empty.hidden=found>0;
 }
 function status(kind,message){
  root.classList.remove("huwrep-media-juke-loading","huwrep-media-juke-playing");
  if(kind==="loading")root.classList.add("huwrep-media-juke-loading");
  if(kind==="playing")root.classList.add("huwrep-media-juke-playing");
  state.textContent=message;
 }
 function closePlayer(){
  if(!active)return;
  var old=active;active=null;
  if(old.media&&old.media.tagName&&old.media.tagName.toLowerCase()==="audio"){
   if(typeof old.media.pause==="function")old.media.pause();
   old.media.removeAttribute("src");if(typeof old.media.load==="function")old.media.load();
  }
  if(old.url&&win.URL&&win.URL.revokeObjectURL)win.URL.revokeObjectURL(old.url);
  slot.textContent="";slot.hidden=true;old.row.node.classList.remove("huwrep-media-audio-current");
  old.button.classList.remove("is-active");old.button.setAttribute("aria-expanded","false");
  root.classList.remove("huwrep-media-juke-loaded");close.disabled=true;
  status("idle","Vælg en plade");currentTitle.textContent="Repertoirets optagelser";currentVersion.textContent="Tryk på et nummer nedenfor";
 }
 function openPlayer(row,track,button){
  if(active&&active.row===row&&active.track.src===track.src){Sound.click(d,"stop");closePlayer();applySearch();return;}
  Sound.click(d,"start");closePlayer();Playback.start(owner);
  slot.hidden=false;row.node.classList.add("huwrep-media-audio-current");button.classList.add("is-active");button.setAttribute("aria-expanded","true");
  root.classList.add("huwrep-media-juke-loaded");close.disabled=false;currentTitle.textContent=row.entry.title;currentVersion.textContent=track.label;
  var selection={row:row,track:track,button:button,media:null,url:null};active=selection;
  function valid(){return active===selection;}
  function fallback(){
   if(!valid())return;
   if(track.via&&track.kind!=="drive"){slot.textContent="";selection.media=null;status("idle","Pladen kunne ikke hentes");currentVersion.textContent=DriveFile.why();return;}
   if(selection.media&&selection.media.tagName.toLowerCase()==="audio"){
    selection.media.pause();selection.media.removeAttribute("src");selection.media.load();
   }
   if(selection.url&&win.URL&&win.URL.revokeObjectURL){win.URL.revokeObjectURL(selection.url);selection.url=null;}
   slot.textContent="";
   status("loading","Åbner Drev-afspilleren …");
   currentVersion.textContent=track.label+" · Direkte afspilning er ikke tilgængelig";
   var media=el("iframe","huwrep-media-audio-drive",undefined,slot);selection.media=media;media.title=row.entry.title+" – "+track.label;
   media.setAttribute("allow","autoplay");media.setAttribute("loading","eager");
   media.addEventListener("load",function(){if(valid()&&selection.media===media){status("idle","Drev-afspiller · tryk på afspil");}});
   media.src=track.src;
  }
  function native(src){
   if(!valid())return;
   var media=selection.media;
   if(selection.primed&&media&&media.tagName.toLowerCase()==="audio"){selection.primed=false;media.loop=false;media.controls=true;media.hidden=false;}
   else{slot.textContent="";media=el("audio","huwrep-media-audio-native",undefined,slot);selection.media=media;media.controls=true;media.preload="auto";media.setAttribute("playsinline","");}
   media.addEventListener("play",function(){if(valid()&&selection.media===media){Playback.start(owner);status("loading","Starter pladen …");}});
   media.addEventListener("playing",function(){if(valid()&&selection.media===media)status("playing","Spiller");});
   media.addEventListener("waiting",function(){if(valid()&&selection.media===media&&!media.paused)status("loading","Henter lyd …");});
   media.addEventListener("pause",function(){if(valid()&&selection.media===media)status("idle","Pause");});
   media.addEventListener("ended",function(){if(valid()&&selection.media===media)status("idle","Pladen er færdig");});
   media.addEventListener("error",function(){if(!valid()||selection.media!==media)return;if(track.kind==="drive")fallback();else status("idle","Lydfilen kunne ikke afspilles");});
   media.src=src;status("loading","Starter pladen …");
   try{
    var attempt=media.play();
    if(attempt&&attempt.catch)attempt.catch(function(error){
     if(!valid()||selection.media!==media)return;
     if(error&&error.name==="NotSupportedError"&&track.kind==="drive"){fallback();return;}
     status("idle","Klar · tryk på afspil");
    });
   }catch(error){if(valid())status("idle","Klar · tryk på afspil");}
  }
  function useBlob(blob){
   if(!valid())return;
   try{selection.url=win.URL.createObjectURL(blob);native(selection.url);}catch(error){fallback();}
  }
  if(track.kind==="audio"&&!track.via)native(track.localSrc&&win.location&&win.location.protocol==="file:"?track.localSrc:track.src);
  else if(track.via||track.id&&directAvailable()&&track.prep!=="large"){
   var ready=cached(track);
   if(ready)useBlob(ready);
   else{
    status("loading","Henter pladen fra Drev …");
    currentVersion.textContent=track.label+" · Første hentning kan tage lidt tid";
    // Unlock the same HTML media element inside the user's tap. The silent
    // placeholder is replaced when the authorized file arrives.
    try{
     var primer=el("audio","huwrep-media-audio-native",undefined,slot);primer.hidden=true;primer.loop=true;primer.setAttribute("playsinline","");
     selection.media=primer;selection.primed=true;
     primer.src="data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";
     var unlock=primer.play();if(unlock&&unlock.catch)unlock.catch(function(){});
    }catch(ignore){}
    fetchTrack(track).then(function(blob){if(valid()){currentVersion.textContent=track.label;useBlob(blob);}},fallback);
   }
  }else fallback();
  applySearch();
  if(typeof crown.scrollIntoView==="function"){var rect=crown.getBoundingClientRect();if(rect.bottom<0||rect.top<0||rect.top>(win.innerHeight||800)*.6)crown.scrollIntoView({block:"start",behavior:"auto"});}
 }
 close.addEventListener("click",function(){if(!active)return;var b=active.button;Sound.click(d,"stop");closePlayer();applySearch();b.focus();});
 entries.forEach(function(entry){
  var node=el("article","huwrep-media-audio-row",undefined,list),heading=el("div","huwrep-media-audio-rowhead",undefined,node);
  var a=el("a","huwrep-media-audio-title",entry.title,heading);a.href="#"+encodeURIComponent(entry.title);
  a.addEventListener("click",function(event){if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();self.dispatchEvent({type:"tm-navigate",navigateTo:entry.title,navigateFromTitle:self.getVariable("currentTiddler"),navigateFromNode:a});});
  var buttons=el("div","huwrep-media-audio-versions",undefined,node);
  var row={entry:entry,node:node,search:(entry.title+" "+entry.versions.map(function(v){return v.label;}).join(" ")).toLocaleLowerCase()};
  entry.versions.forEach(function(track,i){
   var b=el("button","huwrep-media-audio-choice",undefined,buttons);b.type="button";b.setAttribute("aria-expanded","false");
   el("span","huwrep-media-juke-key",String(++number).padStart(2,"0"),b);
   el("span","huwrep-media-juke-track",i===0?"Primær optagelse":track.label.replace(/\.(mp3|wav|m4a|flac)$/i,""),b);
   el("span","huwrep-media-juke-arrow","▶",b);
   track.primary=i===0;track.indicator=el("span","huwrep-media-juke-ready","",b);
   track.via=!!track.file&&DriveFile.uses(win,w,track.file);
   // Small files are fetched beforehand, as long as there is room for them.
   if(track.via&&DriveFile.eager(w,track.file)&&planned+DriveFile.size(w,track.file)<=80*1048576){planned+=DriveFile.size(w,track.file);track.prep="queued";}
   else track.prep=track.via?"click":track.kind==="audio"?"direct":directAvailable()?"queued":"external";
   tracks.push(track);
   if(track.kind==="audio"&&!track.via&&win.document){
    var pre=d.createElement("audio");pre.preload="auto";track.preloader=pre;
    pre.addEventListener("canplay",function(){track.prep="ready";updatePrep();});
    pre.src=track.src;
   }
   b.setAttribute("aria-label","Afspil "+entry.title+" – "+track.label);
   b.addEventListener("click",function(){openPlayer(row,track,b);});
  });
  rows.push(row);
 });
 search.addEventListener("input",applySearch);
 reset.addEventListener("click",function(){search.value="";applySearch();search.focus();});
 this.closePlayer=closePlayer;this.release=function(){released=true;if(poll!==null&&win.clearInterval)win.clearInterval(poll);tracks.forEach(function(t){if(t.preloader){t.preloader.removeAttribute("src");t.preloader=null;}});closePlayer();Playback.unregister(owner);};
 applySearch();watch();
 if(win.setInterval)poll=win.setInterval(watch,1500);
};
Gallery.prototype.refresh=function(changed){
 var relevant=Object.keys(changed||{}).some(function(k){return k.indexOf("$:/")!==0;});
 if(relevant&&JSON.stringify(catalogue(this.wiki))!==this.catalogueSignature){if(this.closePlayer)this.closePlayer();this.refreshSelf();return true;}
 return false;
};
Gallery.prototype.onDestroy=function(){if(this.release){this.release();this.release=null;}};
exports["huwiki-repertoire-jukebox"]=Gallery;
exports.catalogue=catalogue;
