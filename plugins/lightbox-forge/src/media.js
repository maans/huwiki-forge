/*\
title: $:/plugins/huwiki/lightbox/media.js
type: application/javascript
module-type: startup

Two additions for audio and video tiddlers:
- TiddlyWiki has no player for WAV and some other types that browsers can play.
- A Google Drive preview address is a web page with Google's player. It is shown
  in a frame. Every other address renders as before.
\*/
(function(){
'use strict';
exports.name='huwiki-lightbox-media';
exports.after=['load-modules'];
exports.before=['startup'];
exports.synchronous=true;
const PREVIEW=/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]{10,200}\/preview$/;
exports.startup=function(){
 const parsers=$tw.Wiki.parsers;
 for(const [type,like] of [['audio/wav','audio/mpeg'],['audio/x-wav','audio/mpeg'],['audio/webm','audio/mpeg'],['audio/aac','audio/mpeg'],['audio/flac','audio/mpeg'],['video/quicktime','video/mp4']])
  if(!parsers[type]&&parsers[like])parsers[type]=parsers[like];
 for(const type of Object.keys(parsers).filter(x=>/^(?:audio|video)\//.test(x))){
  const Before=parsers[type],audio=type.startsWith('audio/');
  parsers[type]=function(type,text,options){
   if(text||!options||!PREVIEW.test(options._canonical_uri||''))return new Before(type,text,options);
   this.tree=[{type:'element',tag:'iframe',attributes:{src:{type:'string',value:options._canonical_uri},class:{type:'string',value:'huwiki-drive-preview'+(audio?' huwiki-drive-audio':'')},allow:{type:'string',value:'autoplay; fullscreen'}}}];
   this.source=text;this.type=type;
  };
 }
};
exports.PREVIEW=PREVIEW;
})();
