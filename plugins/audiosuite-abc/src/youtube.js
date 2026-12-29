/*\
title: $:/plugins/huwiki/audiosuite-abc/youtube.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// Makes YouTube's own embedded player behave like an ordinary media element,
// so the score can follow either. The player stays visible and unchanged. Its
// sound cannot be read, and is never copied or replaced.
exports.address=function(id){return "https://www.youtube.com/watch?v="+id;};
exports.mount=function(host,id,options){
 var doc=host.ownerDocument,win=doc.defaultView,tr=options.tr,events=new EventTarget(),player=null,state=-1,closed=false,rate=1,ready=false;
 var frame=doc.createElement("iframe"),shared=require("$:/plugins/huwiki/abc/mini-youtube.js"),web=shared.origin?shared.origin(win):"";
 frame.src=(options.login?"https://www.youtube.com/embed/":"https://www.youtube-nocookie.com/embed/")+id+"?enablejsapi=1&playsinline=1&rel=0"+(web?"&origin="+encodeURIComponent(web):"");
 frame.title="YouTube";frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";frame.allowFullscreen=true;frame.referrerPolicy="strict-origin-when-cross-origin";
 host.appendChild(frame);if(shared.identify)shared.identify(frame);
 function send(type){if(!closed)events.dispatchEvent(new Event(type));}
 function call(name,value){try{if(player&&player[name])return player[name](value);}catch(e){}}
 // YouTube reports its time a few times a second. Continue smoothly between
 // reports, and after a jump trust the new place until YouTube agrees.
 var raw=-1,anchor=0,since=0,goal=null,goalSince=0;
 function now(){return win.performance.now()/1000;}
 function time(){
  var t=Number(call("getCurrentTime"))||0,at=now();
  if(goal!==null){if(Math.abs(t-goal)<.6&&t!==raw||at-goalSince>3)goal=null;else return goal;}
  if(t!==raw){raw=t;anchor=t;since=at;}
  return state===1?anchor+Math.min(1,at-since)*rate:t;
 }
 var ticking=win.setInterval(function(){if(state===1)send("timeupdate");},200);
 var media={
  tube:true,muted:false,seeking:false,preservesPitch:true,defaultPlaybackRate:1,frame:frame,
  addEventListener:function(type,fn){events.addEventListener(type,fn);},
  play:function(){call("playVideo");return Promise.resolve();},
  pause:function(){call("pauseVideo");},
  rates:function(){var r=call("getAvailablePlaybackRates");return Array.isArray(r)&&r.length?r:[1];},
  destroy:function(){closed=true;win.clearInterval(ticking);call("destroy");frame.remove();}
 };
 Object.defineProperties(media,{
  currentTime:{get:time,set:function(t){goal=Math.max(0,t);goalSince=now();raw=-1;call("seekTo",goal);if(player&&player.seekTo)try{player.seekTo(goal,true);}catch(e){}send("seeking");send("seeked");}},
  duration:{get:function(){return Number(call("getDuration"))||NaN;}},
  paused:{get:function(){return state!==1&&state!==3;}},
  ended:{get:function(){return state===0;}},
  playbackRate:{get:function(){return rate;},set:function(r){rate=r;call("setPlaybackRate",r);}}
 });
 function problem(code){
  options.onError(code===153?(web?tr("YouTube vil ikke vise videoen på denne side.","YouTube will not show the video on this page."):
    tr("YouTube afspiller ikke videoer i en wiki, der er åbnet som en fil. Åbn wikien fra en webadresse, fx Forge eller TiddlyDock.","YouTube does not play videos in a wiki opened as a file. Open the wiki from a web address, such as Forge or TiddlyDock.")):
   code===101||code===150?tr("Videoens ejer tillader ikke, at den vises på andre sider. Prøv en anden video.","The owner does not allow this video on other sites. Try another video."):
   code===100||code===2?tr("Videoen findes ikke. Kontrollér linket.","The video does not exist. Check the link."):
   tr("Videoen kan ikke afspilles her.","The video cannot be played here."));
 }
 function start(YT){
  if(closed)return;
  player=new YT.Player(frame,{events:{
   onReady:function(e){player=e&&e.target||player;ready=true;send("loadedmetadata");},
   onStateChange:function(e){
    var before=state;state=e.data;raw=-1;
    if(state===1){send(before===1?"timeupdate":"play");send("loadedmetadata");}
    else if(state===0||state===2)send("pause");
   },
   onPlaybackRateChange:function(e){rate=Number(e.data)||1;raw=-1;send("ratechange");},
   onError:function(e){problem(e.data);}
  }});
 }
 if(win.YT&&win.YT.Player)start(win.YT);
 else{
  var previous=win.onYouTubeIframeAPIReady;
  win.onYouTubeIframeAPIReady=function(){try{if(previous)previous();}finally{start(win.YT);}};
  if(!doc.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
   var script=doc.createElement("script");script.src="https://www.youtube.com/iframe_api";script.async=true;
   script.onerror=function(){script.remove();options.onError(tr("Der er ingen forbindelse til YouTube.","There is no connection to YouTube."));};
   doc.body.appendChild(script);
  }
 }
 return media;
};
})();
