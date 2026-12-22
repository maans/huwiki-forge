/*\
title: $:/plugins/huwiki/repertoire/retro-sound.js
type: application/javascript
module-type: library
\*/
"use strict";
var enabled=false,ctx;
exports.enabled=function(){return enabled;};
exports.toggle=function(){enabled=!enabled;return enabled;};
exports.click=function(doc,kind){
 if(!enabled)return;
 try{
  var win=doc.defaultView,C=win&&(win.AudioContext||win.webkitAudioContext);
  if(!C)return;
  ctx=ctx||new C();if(ctx.state==="suspended")ctx.resume().catch(function(){});
  var t=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
  osc.type="triangle";osc.frequency.setValueAtTime(kind==="stop"?155:380,t);osc.frequency.exponentialRampToValueAtTime(82,t+.045);
  filter.type="lowpass";filter.frequency.value=1050;
  gain.gain.setValueAtTime(.055,t);gain.gain.exponentialRampToValueAtTime(.001,t+.075);
  osc.connect(filter);filter.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.08);
 }catch(e){}
};
exports.control=function(doc,host){
 var b=doc.createElement("button");b.type="button";b.className="huwrep-media-retro-sfx";host.appendChild(b);
 function update(){b.textContent="Kliklyde: "+(enabled?"til":"fra");b.setAttribute("aria-pressed",String(enabled));}
 update();b.addEventListener("click",function(){exports.toggle();update();exports.click(doc,"start");});b.addEventListener("focus",update);
 return b;
};
