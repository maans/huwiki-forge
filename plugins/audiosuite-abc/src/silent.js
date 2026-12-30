/*\
title: $:/plugins/huwiki/audiosuite-abc/silent.js
type: application/javascript
module-type: library
\*/
(function(){
"use strict";
// A clock with the same controls as a recording. A tune without a recording can
// then be played, followed and edited in the same view.
exports.mount=function(duration){
 const player=new EventTarget();let at=0,since=0,paused=true,rate=1,timer=0;
 const now=()=>performance.now()/1000,say=type=>setTimeout(()=>player.dispatchEvent(new Event(type)));
 const real=()=>paused?at:Math.min(player.duration,at+(now()-since)*rate);
 const set=value=>{at=Math.max(0,Math.min(player.duration,value));since=now();clearTimeout(timer);if(!paused)timer=setTimeout(()=>{at=player.duration;paused=true;say("pause");},(player.duration-at)/rate*1000);};
 Object.defineProperties(player,{
  currentTime:{get:real,set(v){set(Number(v)||0);say("seeked");}},
  paused:{get:()=>paused},ended:{get:()=>paused&&at>=player.duration-.001},
  playbackRate:{get:()=>rate,set(v){const t=real();rate=v||1;set(t);}}
 });
 player.silent=true;player.duration=duration;player.seeking=false;
 player.play=()=>{if(!paused)return Promise.resolve();if(at>=player.duration-.001)at=0;paused=false;set(at);say("play");return Promise.resolve();};
 player.pause=()=>{if(paused)return;at=real();paused=true;clearTimeout(timer);say("pause");};
 // A changed tune can be longer or shorter.
 player.resize=value=>{const t=real();player.duration=value;set(Math.min(t,value));};
 player.destroy=()=>{clearTimeout(timer);paused=true;};
 return player;
};
})();
