/*\
title: $:/plugins/huwiki/abc/mini-youtube.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
var apis=new WeakMap();
function loadApi(doc){
 var win=doc.defaultView;if(win.YT&&win.YT.Player)return Promise.resolve(win.YT);
 if(apis.has(win))return apis.get(win);
 var promise=new Promise(function(resolve,reject){
  var previous=win.onYouTubeIframeAPIReady;
  win.onYouTubeIframeAPIReady=function(){try{if(previous)previous();}finally{resolve(win.YT);}};
  var script=doc.createElement("script");script.src="https://www.youtube.com/iframe_api";script.async=true;
  script.onerror=function(){apis.delete(win);reject(Error("YouTube-styringen kunne ikke indlæses. Brug videoens egen afspilknap."));};doc.body.appendChild(script);
 });apis.set(win,promise);return promise;
}
function id(value){
 var text=String(value||"").trim(),match;
 if(/^[A-Za-z0-9_-]{11}$/.test(text))return text;
 if((match=/^https?:\/\/(?:www\.)?youtu\.be\/([A-Za-z0-9_-]{11})(?:[?#]|$)/i.exec(text)))return match[1];
 if((match=/^https?:\/\/(?:(?:www|m|music)\.)?youtube\.com\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})(?:[?#]|$)/i.exec(text)))return match[1];
 if(/^https?:\/\/(?:(?:www|m|music)\.)?youtube\.com\/watch\?/i.test(text)&&(match=/[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/.exec(text)))return match[1];
 return "";
}
function work(wiki,title){
 var t=wiki&&wiki.getTiddler(title),seen={};
 while(t&&!seen[t.fields.title]){
  seen[t.fields.title]=true;
  var next=t.fields["repertoire-work-title"]||t.fields["music-title"];
  if(!next)break;
  t=wiki.getTiddler(next)||t;if(t.fields.title===next&&seen[next])break;
 }
 return t;
}
exports.video=function(wiki,title){var t=work(wiki,title),f=t&&t.fields||{};return {note:f["repertoire-youtube-note"]||"",id:id(f["repertoire-youtube"]),title:f["repertoire-youtube-title"]||f.caption||f.title||title,start:Math.max(0,parseInt(f["repertoire-youtube-start"],10)||0),workTitle:f.title||title};};
var loginKey='huwabc.youtubeLogin',sessionLogin;
exports.loginEnabled=function(doc){
 if(sessionLogin!==undefined)return sessionLogin;
 try{return doc.defaultView.localStorage.getItem(loginKey)!=='off';}catch(ignore){return true;}
};
exports.mount=function(host,options){
 var doc=host.ownerDocument,wiki=options.wiki,frame=null,player=null,ready=false,pendingPlay=false,playing=false,failed=false,generation=0,closed=false,visible=false;
 function el(tag,text){var n=doc.createElement(tag);if(text)n.textContent=text;return n;}
 function state(value){playing=value;if(options.onState)options.onState(value);}
 function stop(){generation++;ready=false;pendingPlay=false;if(player){try{player.destroy();}catch(ignore){}player=null;}if(frame){frame.src="about:blank";frame.remove();frame=null;}state(false);}
 function draw(resume){
  stop();failed=false;host.textContent="";
  var clip=exports.video(wiki,options.title);
  if(clip.id&&visible){
   frame=el("iframe");frame.className="huwabc-mini-youtube-frame";frame.title=clip.title+" · YouTube";
   var signedPlayer=exports.loginEnabled(doc);
   frame.src=(signedPlayer?"https://www.youtube.com/embed/":"https://www.youtube-nocookie.com/embed/")+clip.id+"?enablejsapi=1&autoplay=0&playsinline=1&rel=0"+(/^https?:$/.test(doc.defaultView.location.protocol)?"&origin="+encodeURIComponent(doc.defaultView.location.origin):"")+"&start="+Math.floor(resume?resume.time:clip.start);
   frame.style.cssText="width:100%;aspect-ratio:16/9;min-height:200px;border:0";
   frame.setAttribute("allow","autoplay; encrypted-media; picture-in-picture; fullscreen");frame.setAttribute("allowfullscreen","");frame.setAttribute("referrerpolicy","strict-origin-when-cross-origin");host.appendChild(frame);
   var token=generation,target=frame;
   loadApi(doc).then(function(YT){
    if(closed||!visible||token!==generation)return;
    player=new YT.Player(target,{events:{onReady:function(){if(token!==generation)return;ready=true;if(resume&&resume.time>0&&player.seekTo)player.seekTo(resume.time,true);if(pendingPlay){pendingPlay=false;player.playVideo();}},onStateChange:function(event){if(token!==generation)return;if(event.data===1&&options.onPlay)options.onPlay();state(event.data===1||event.data===3);},onError:function(event){if(token!==generation)return;failed=true;pendingPlay=false;state(false);host.appendChild(el("p",event&&event.data===153?"YouTube kræver en webadresse. Åbn wikiens webudgave eller brug Åbn på YouTube.":"Videoen kan ikke afspilles her. Brug Åbn på YouTube eller vælg en anden video."));}}});
   }).catch(function(error){if(!closed&&token===generation)host.appendChild(el("p",error.message));});
   var link=el("a","Åbn på YouTube ↗");link.href="https://www.youtube.com/watch?v="+clip.id;link.target="_blank";link.rel="noopener noreferrer";host.appendChild(link);
   var label=el('label'),account=el('input');account.type='checkbox';account.checked=signedPlayer;
   label.style.cssText='display:block;margin:6px 0;font-size:13px';
   label.appendChild(account);label.appendChild(el('span',/^en/i.test(doc.documentElement&&doc.documentElement.lang||'')?' Use YouTube login (cookies)':' Brug YouTube-login (cookies)'));
   account.onchange=function(){
    sessionLogin=account.checked;
    try{doc.defaultView.localStorage.setItem(loginKey,sessionLogin?'on':'off');}catch(ignore){}
    draw(checkpoint());
   };host.appendChild(label);
   if(options.onProject){
    var project=el("button","Afspil på projektoren");project.type="button";host.appendChild(project);
    project.onclick=function(){
     var pos=checkpoint(),result=options.onProject(clip,pos?pos.time:clip.start);
     if(result===true)draw();
     else message.textContent=result||"Projektorvinduet kunne ikke åbnes.";
    };
   }
  }else if(!clip.id)host.appendChild(el("p","Der er endnu ikke knyttet en YouTube-video til dette nummer."));
  if(resume&&resume.playing){pendingPlay=true;state(true);}

  var edit=el("details"),summary=el("summary",clip.id?"Skift YouTube-video":"Tilføj YouTube-video");edit.appendChild(summary);
  var input=el("input");input.type="url";input.placeholder="https://www.youtube.com/watch?v=…";input.setAttribute("aria-label","YouTube-link til nummeret");input.style.cssText="width:100%;box-sizing:border-box";
  if(clip.id)input.value="https://www.youtube.com/watch?v="+clip.id;
  var save=el("button","Gem videolink"),message=el("p");save.type="button";message.setAttribute("role","status");
  save.addEventListener("click",function(){
   var videoId=id(input.value),t=work(wiki,options.title);
   if(!videoId){message.textContent="Indsæt et gyldigt link til én YouTube-video.";return;}
   if(!t||!wiki.addTiddler){message.textContent="Videolinket kan ikke gemmes her.";return;}
   wiki.addTiddler(new $tw.Tiddler(t,{"repertoire-youtube":"https://www.youtube.com/watch?v="+videoId,"repertoire-youtube-match":"manual","repertoire-youtube-title":"","repertoire-youtube-note":"","repertoire-youtube-start":""}));draw();
  });
  edit.appendChild(input);edit.appendChild(save);edit.appendChild(message);host.appendChild(edit);
 }
 function checkpoint(){
  if(!frame)return null;
  var time=exports.video(wiki,options.title).start;
  try{if(player&&player.getCurrentTime)time=Number(player.getCurrentTime())||time;}catch(ignore){}
  return {time:Math.max(0,time),playing:playing||pendingPlay};
 }
 return {checkpoint:checkpoint,restoreAfterMove:function(resume){if(!closed&&visible&&resume)draw(resume);},show:function(){if(closed)return;visible=true;if(!frame)draw();},hide:function(){visible=false;stop();},isPlaying:function(){return playing||pendingPlay;},toggle:function(){if(closed||!visible||failed){pendingPlay=false;state(false);return false;}if(!ready){pendingPlay=!pendingPlay;state(pendingPlay);return true;}var pause=playing;state(!pause);if(pause)player.pauseVideo();else player.playVideo();return true;},stop:stop,refresh:function(){if(visible&&!closed)draw();},destroy:function(){closed=true;stop();failed=false;host.textContent="";}};
};
exports.id=id;
})();

