/*\
title: $:/plugins/huwiki/lightbox/compat.js
type: application/javascript
module-type: startup

TiddlyWiki 5.4 assigns scrollLeft and then scrollTop. With CSS smooth scrolling
the second assignment cancels the first, so the lightbox stayed on its image.
TiddlyWiki 5.5 sets both in one call. Only the lightbox track is affected here.
Also notes on each <img> which tiddler or address it shows; the page only has src.
This must happen before the first page is drawn.
\*/
(function(){
'use strict';
exports.name='huwiki-lightbox-compat';
exports.platforms=['browser'];
exports.after=['load-modules'];
exports.before=['startup'];
exports.synchronous=true;
exports.startup=function(){
 const image=require('$:/core/modules/widgets/image.js').image.prototype,render=image.render;
 image.render=function(){
  render.apply(this,arguments);
  const node=this.domNodes[this.domNodes.length-1];
  if(node&&!node.isTiddlyWikiFakeDom)node.huwikiImage=this.imageSource;
 };
 const proto=require('$:/core/modules/widgets/scrollable.js').scrollable.prototype,before=proto.scrollIntoView;
 if(typeof before!=='function'||/\.scrollTo\(/.test(String(before)))return;
 proto.scrollIntoView=function(element,callback,options){
  const track=this.outerDomNode;
  if(!element||!track||!track.classList||!track.classList.contains('tc-lightbox-track'))return before.apply(this,arguments);
  this.cancelScroll();
  const from=track.getBoundingClientRect(),to=element.getBoundingClientRect();
  track.scrollTo({left:track.scrollLeft+to.left-from.left,top:track.scrollTop});
  if(callback)callback();
 };
};
})();
