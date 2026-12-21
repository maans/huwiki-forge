/*\
title: $:/plugins/huwiki/repertoire/youtube-video.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var Youtube=null;try{if(typeof require==='function')Youtube=require('$:/plugins/huwiki/abc/mini-youtube.js');}catch(ignore){}
var MATCH={original:'Originalindspilning / originalkunstner',early:'Tidlig indspilning',traditional:'Traditionel udgave',own:'Orkestrets egen optagelse',arrangement:'Arrangementmatch',likely:'Sandsynligt arrangement · ikke bekræftet',reference:'Lytteeksempel · arrangement ikke bekræftet',manual:'Valgt videolink'};
exports.mount=function(host,options){
 var doc=host.ownerDocument,clip=options.video||{},closed=false;
 function el(tag,cls,text){var n=doc.createElement(tag);n.className=cls||'';if(text)n.textContent=text;return n;}
 var wrapper=el('section','huwrep-youtube'),viewport=el('div','huwrep-youtube-player');
 wrapper.setAttribute('aria-label','YouTube · '+options.title);
 wrapper.appendChild(viewport);host.appendChild(wrapper);
 var player;
 if(Youtube&&typeof Youtube.attach==='function')player=Youtube.attach(viewport,{wiki:options.wiki,clip:clip,priority:2,frameClass:'huwrep-youtube-frame',onState:options.onState,onPlay:options.onPlay});
 else{
  // Older ABC packages lack the shared media session. Keep click-to-play
  // video available while the plugin pair is being upgraded.
  var frame=el('iframe','huwrep-youtube-frame');
  frame.src='https://www.youtube-nocookie.com/embed/'+clip.id+'?autoplay=0&playsinline=1&rel=0&start='+(clip.start||0);
  frame.title=clip.title||options.title+' · YouTube';frame.setAttribute('allow','autoplay; encrypted-media; picture-in-picture; fullscreen');frame.setAttribute('allowfullscreen','');frame.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
  viewport.appendChild(frame);player={toggle:function(){return false;},pause:function(){frame.src=frame.src;},destroy:function(){frame.src='about:blank';frame.remove();}};
 }
 var caption=el('div','huwrep-youtube-caption');
 if(clip.title)caption.appendChild(el('strong','',clip.title));
 if(clip.match)caption.appendChild(el('span','huwrep-muted',MATCH[clip.match]||'Lytteeksempel'));
 if(clip.note)caption.appendChild(el('p','huwrep-muted',clip.note));
 var link=el('a','huwrep-button','Åbn på YouTube ↗');link.href='https://www.youtube.com/watch?v='+clip.id+(clip.start?'&t='+clip.start:'');link.target='_blank';link.rel='noopener noreferrer';caption.appendChild(link);
 caption.appendChild(el('small','huwrep-muted','Hvis videoen ikke kan afspilles her, kan du åbne den på YouTube.'));
 wrapper.appendChild(caption);
 return {element:wrapper,toggle:function(){return player&&player.toggle();},pause:function(){if(player)player.pause();},destroy:function(){if(closed)return;closed=true;if(player)player.destroy();wrapper.remove();}};
};
})();
