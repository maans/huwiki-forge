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
// YouTube must be told which site shows the video (error 153). A Forge demo runs
// in a blob: frame, which has no address to tell. The page around it does, and
// it is the site showing the video, so let that page open the player.
exports.origin=function(win){
 var origin=String(win.location.origin||"");return /^https?:\/\//.test(origin)?origin:"";
};
var named=0;
exports.identify=function(frame){
 try{
  var win=frame.ownerDocument.defaultView,outer=win.parent;
  if(win.location.protocol!=="blob:"||outer===win||!/^https?:$/.test(outer.location.protocol)||!frame.isConnected)return false;
  frame.name="forge-youtube-"+(++named)+"-"+Date.now();
  var link=outer.document.createElement("a");link.href=frame.src;link.target=frame.name;link.referrerPolicy="strict-origin-when-cross-origin";
  var doc=frame.ownerDocument,typing=doc.hasFocus(),tries=0;
  outer.document.body.appendChild(link);link.click();link.remove();
  // The browser gives the opened frame the keyboard a moment later. Return it.
  if(typing){var timer=win.setInterval(function(){
   if(!doc.hasFocus()&&outer.document.hasFocus()){var active=doc.activeElement;win.focus();if(active&&active!==doc.body&&active!==frame)active.focus({preventScroll:true});}
   if(++tries>=30)win.clearInterval(timer);
  },50);}
  return true;
 }catch(e){return false;}
};
function work(wiki,title){
 var t=wiki&&typeof wiki.getTiddler==='function'&&wiki.getTiddler(title),seen={};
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
var sessionsByWiki=new WeakMap();
function findSession(wiki,clip){
 var sessions=sessionsByWiki.get(wiki);
 if(!sessions){sessions=new Map();sessionsByWiki.set(wiki,sessions);}
 if(!sessions.has(clip.id))sessions.set(clip.id,{
  views:new Set(),driver:null,time:Math.max(0,Number(clip.start)||0),playing:false,error:''
 });
 return {sessions:sessions,session:sessions.get(clip.id)};
}
function readTime(session){
 var player=session.driver&&session.driver.player;
 if(player&&player.getCurrentTime){
  try{var time=player.getCurrentTime();if(Number.isFinite(time))session.time=time;}catch(ignore){}
 }
 return session.time;
}
function notify(session){
 session.views.forEach(function(view){view.update(session);});
}
function setPlaying(session,value){
 if(session.playing===value)return;
 session.playing=value;notify(session);
}
function removeDriver(session){
 var driver=session.driver;if(!driver)return;
 readTime(session);session.driver=null;
 if(driver.player){try{driver.player.destroy();}catch(ignore){}}
 driver.frame.src='about:blank';driver.frame.remove();
}
function chooseDriver(session){
 var selected=null;
 session.views.forEach(function(view){
  if(view.host.isConnected&&(!selected||view.priority>selected.priority))selected=view;
 });
 if(session.driver&&session.driver.view===selected)return;
 removeDriver(session);
 if(selected)selected.mountPlayer(session);
 notify(session);
}
exports.attach=function(host,options){
 var doc=host.ownerDocument,clip=options.clip,win=doc.defaultView,closed=false;
 if(!clip||!id(clip.id)||!options.wiki)return null;
 var registry=findSession(options.wiki,clip),session=registry.session;
 var area=doc.createElement('div'),status=doc.createElement('div');
 area.className='huwabc-shared-youtube-player';
 status.setAttribute('role','status');
 status.hidden=true;
 status.style.cssText=options.priority===3?
  'position:fixed;bottom:3.5rem;left:1rem;padding:.4em .65em;color:white;background:#202020;pointer-events:none':
  'padding:.35em 0';
 host.append(area,status);
 var lastPlaying;
 function command(value){
  if(closed)return false;
  chooseDriver(session);
  var driver=session.driver;
  if(!driver)return false;
  session.error='';setPlaying(session,value);notify(session);
  if(driver.ready&&driver.player){
   if(value)driver.player.playVideo();else driver.player.pauseVideo();
  }
  return true;
 }
 function toggle(){return command(!session.playing);}
 var view={
  host:host,priority:options.priority||1,
  update:function(current){
   var owner=current.driver&&current.driver.view;
   status.textContent=current.error||(!owner||owner===view?'':owner.priority===3?'Videoen vises på projektoren.':owner.priority===2?'Videoen vises i Nodebogen.':'Videoen vises i minimixeren.');
   status.hidden=!status.textContent;
   area.hidden=owner!==view;
   if(lastPlaying!==current.playing){
    lastPlaying=current.playing;
    if(lastPlaying&&options.onPlay)options.onPlay();
    if(options.onState)options.onState(lastPlaying);
   }
  },
  mountPlayer:function(current){
   var frame=doc.createElement('iframe'),driver={view:view,frame:frame,player:null,ready:false};
   current.driver=driver;current.error='';
   var time=current.time;
   var origin=exports.origin(win)?'&origin='+encodeURIComponent(exports.origin(win)):'';
   frame.src=(exports.loginEnabled(doc)?'https://www.youtube.com/embed/':'https://www.youtube-nocookie.com/embed/')+
    clip.id+'?enablejsapi=1&autoplay=0&playsinline=1&rel=0'+origin+'&start='+Math.floor(time);
   frame.className=options.frameClass||'huwabc-mini-youtube-frame';
   frame.style.cssText=options.frameStyle||'width:100%;aspect-ratio:16/9;min-height:200px;border:0';
   frame.title=clip.title||'YouTube';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
   frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';area.appendChild(frame);exports.identify(frame);
   function unavailable(message){
    if(current.driver!==driver)return;
    current.error=message;setPlaying(current,false);notify(current);
   }
   loadApi(doc).then(function(YT){
    if(closed||current.driver!==driver)return;
    driver.player=new YT.Player(frame,{events:{
     onReady:function(event){
      if(current.driver!==driver)return;
      driver.ready=true;driver.player=(event&&event.target||driver.player);
      if(driver.player&&time>0)driver.player.seekTo(time,true);
      if(driver.player&&current.playing)driver.player.playVideo();
     },
     onStateChange:function(event){
      if(current.driver!==driver)return;
      if(event.data===1)setPlaying(current,true);
      if(event.data===0||event.data===2)setPlaying(current,false);
     },
     onAutoplayBlocked:function(){unavailable('Tryk Afspil for at fortsætte i dette vindue.');},
     onError:function(){unavailable('Videoen kunne ikke afspilles her.');}
    }});
   }).catch(function(){unavailable('YouTube-styringen kunne ikke indlæses.');});
  }
 };
 function destroy(){
  if(closed)return;closed=true;
  win.removeEventListener('pagehide',destroy);
  win.removeEventListener('beforeunload',destroy);
  session.views.delete(view);
  chooseDriver(session);
  area.remove();status.remove();
  // A widget can be replaced synchronously in the same wiki refresh.
  Promise.resolve().then(function(){if(!session.views.size&&registry.sessions.get(clip.id)===session)registry.sessions.delete(clip.id);});
 }
 win.addEventListener('pagehide',destroy);
 win.addEventListener('beforeunload',destroy);
 session.views.add(view);chooseDriver(session);view.update(session);
 return {
  toggle:toggle,play:function(){return command(true);},pause:function(){return command(false);},
  checkpoint:function(){return {time:readTime(session),playing:session.playing};},
  reload:function(ownedOnly,resume){
   if(ownedOnly&&(!session.driver||session.driver.view!==view))return;
   removeDriver(session);
   if(resume)session.time=resume.time;
   chooseDriver(session);
  },
  destroy:destroy
 };
};
exports.position=function(wiki,clip){
 var sessions=sessionsByWiki.get(wiki),session=sessions&&sessions.get(clip.id);
 return session?{time:readTime(session),playing:session.playing}:null;
};
exports.mount=function(host,options){
 var doc=host.ownerDocument,wiki=options.wiki,handle=null,closed=false,visible=false,shownId='',shownTitle='';
 function el(tag,text){var n=doc.createElement(tag);if(text)n.textContent=text;return n;}
 function clip(){return exports.video(wiki,options.title);}
 function stop(){if(handle)handle.pause();}
 function hide(){visible=false;if(handle){handle.destroy();handle=null;}if(options.onState)options.onState(false);}
 function draw(){
  if(handle){handle.destroy();handle=null;}
  host.textContent="";
  var currentClip=clip();shownId=currentClip.id;shownTitle=currentClip.title;
  if(currentClip.id&&visible){
   var viewport=el('div');host.appendChild(viewport);
   handle=exports.attach(viewport,{wiki:wiki,clip:currentClip,onState:options.onState,onPlay:options.onPlay});
   var signedPlayer=exports.loginEnabled(doc);
   var link=el("a","Åbn på YouTube ↗");link.href="https://www.youtube.com/watch?v="+currentClip.id;link.target="_blank";link.rel="noopener noreferrer";host.appendChild(link);
   var label=el('label'),account=el('input');account.type='checkbox';account.checked=signedPlayer;
   label.style.cssText='display:block;margin:6px 0;font-size:13px';
   label.appendChild(account);label.appendChild(el('span',/^en/i.test(doc.documentElement&&doc.documentElement.lang||'')?' Use YouTube login (cookies)':' Brug YouTube-login (cookies)'));
   account.onchange=function(){
    sessionLogin=account.checked;
    try{doc.defaultView.localStorage.setItem(loginKey,sessionLogin?'on':'off');}catch(ignore){}
    if(handle)handle.reload();
   };host.appendChild(label);
   if(options.onProject){
    var project=el("button","Afspil på projektoren");project.type="button";host.appendChild(project);
    project.onclick=function(){
     var pos=checkpoint(),result=options.onProject(currentClip,pos?pos.time:currentClip.start);
     if(result===true){if(handle)handle.play();}
     else message.textContent=result||"Projektorvinduet kunne ikke åbnes.";
    };
   }
  }else if(!currentClip.id)host.appendChild(el("p","Der er endnu ikke knyttet en YouTube-video til dette nummer."));

  var edit=el("details"),summary=el("summary",currentClip.id?"Skift YouTube-video":"Tilføj YouTube-video");edit.appendChild(summary);
  var input=el("input");input.type="url";input.placeholder="https://www.youtube.com/watch?v=…";input.setAttribute("aria-label","YouTube-link til nummeret");input.style.cssText="width:100%;box-sizing:border-box";
  if(currentClip.id)input.value="https://www.youtube.com/watch?v="+currentClip.id;
  var save=el("button","Gem videolink"),message=el("p");save.type="button";message.setAttribute("role","status");
  save.addEventListener("click",function(){
   var videoId=id(input.value),t=work(wiki,options.title);
   if(!videoId){message.textContent="Indsæt et gyldigt link til én YouTube-video.";return;}
   if(!t||!wiki.addTiddler){message.textContent="Videolinket kan ikke gemmes her.";return;}
   wiki.addTiddler(new $tw.Tiddler(t,{"repertoire-youtube":"https://www.youtube.com/watch?v="+videoId,"repertoire-youtube-match":"manual","repertoire-youtube-title":"","repertoire-youtube-note":"","repertoire-youtube-start":""}));draw();
  });
  edit.appendChild(input);edit.appendChild(save);edit.appendChild(message);host.appendChild(edit);
 }
 function checkpoint(){return exports.position(wiki,clip());}
 return {checkpoint:checkpoint,show:function(){if(closed||visible)return;visible=true;draw();},hide:hide,
  isPlaying:function(){var state=checkpoint();return !!(state&&state.playing);},
  toggle:function(){return !!(handle&&handle.toggle());},stop:stop,
  refresh:function(){var next=clip();if(visible&&!closed&&(shownId!==next.id||shownTitle!==next.title))draw();},
  restoreAfterMove:function(resume){if(handle)handle.reload(true,resume);},
  destroy:function(){closed=true;hide();host.textContent="";}};
};
exports.id=id;
})();
