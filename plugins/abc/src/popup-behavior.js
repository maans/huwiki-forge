/*\
title: $:/plugins/huwiki/abc/popup-behavior.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
exports.bind=function(root,options){
 options=options||{};var d=root.ownerDocument,win=d.defaultView;
 function pointer(event){
  if(!root.isConnected||root.hidden)return;
  var eye=event.target.closest&&event.target.closest('.huwabc-mini-mixer-view');
  var mixer=eye&&eye.closest('.huwabc-mini-mixer');
  Array.from(root.querySelectorAll(options.detailsSelector||'details[open]')).forEach(function(menu){
   // Closing the grouping editor on pointerdown moves the eye before its click.
   if(mixer&&mixer.contains(menu)&&menu.closest('.huwabc-staff-groups'))return;
   if(!menu.contains(event.target)&&!(options.keepOpen&&options.keepOpen(menu,event.target))){menu.open=false;if(options.onClose)options.onClose(menu);}
  });
  if(options.onPointer)options.onPointer(event.target);
  if(!root.contains(event.target)&&options.onOutside)options.onOutside(event.target);
 }
 function canScroll(node,delta){
  if(!node||node.scrollHeight<=node.clientHeight+1)return false;
  var css=win.getComputedStyle(node);if(!/(auto|scroll)/.test(css.overflowY))return false;
  return delta<0?node.scrollTop>0:node.scrollTop+node.clientHeight<node.scrollHeight-1;
 }
 function canScrollAxis(node,delta,horizontal){
  if(!delta)return false;
  var range=horizontal?(node.scrollWidth||0)-(node.clientWidth||0):(node.scrollHeight||0)-(node.clientHeight||0);
  if(range<=1)return false;
  var css=win.getComputedStyle(node),overflow=horizontal?css.overflowX:css.overflowY;
  // A native select list can scroll even when its computed overflow is visible.
  if(!/(auto|scroll)/.test(overflow)&&node.tagName!=='SELECT')return false;
  var offset=horizontal?node.scrollLeft:node.scrollTop,rtl=horizontal&&css.direction==='rtl';
  return delta<0?offset>(rtl?-range:0):offset<(rtl?0:range)-1;
 }
 function canScrollWithin(target,dx,dy){
  var node=target;
  while(node&&root.contains(node)){
   // A diagonal gesture can still scroll a vertical list when its larger
   // component is horizontal; CSS contains whichever axis has no room.
   if(canScrollAxis(node,dy,false)||canScrollAxis(node,dx,true))return true;
   if(node===root)break;node=node.parentElement;
  }
  return false;
 }
 function contain(event,dx,dy){
  if(!root.isConnected||root.hidden||!root.contains(event.target))return;
  event.stopPropagation();
  if(event.defaultPrevented||!dx&&!dy)return;
  // Horizontal touch dragging is the range control's native value change,
  // not scrolling. Cancelling it prevents volume/reverb sliders from moving.
  if(event.type==='touchmove'&&event.target.tagName==='INPUT'&&event.target.type==='range'&&Math.abs(dx)>Math.abs(dy))return;
  // Keep native scrolling and momentum inside the panel. CSS overscroll
  // containment handles the remainder when a gesture reaches a list edge;
  // this guard also covers headers and tabs with no scrollable contents.
  if(!canScrollWithin(event.target,dx,dy)&&event.cancelable!==false)event.preventDefault();
 }
 function wheel(event){
  if(options.containScroll){
   if(event.ctrlKey)return; // Trackpad pinch / browser zoom is not panel scrolling.
   var dx=event.deltaX||0,dy=event.deltaY||0;
   if(event.shiftKey&&!dx){dx=dy;dy=0;}
   contain(event,dx,dy);return;
  }
  if(event.defaultPrevented||event.ctrlKey||!event.deltaY)return;
  var popup=event.target.closest&&event.target.closest('details[open],.huwabc-mini-mixer,.huwrep-book-list');
  if(!popup||!root.contains(popup))return;
  var delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?root.clientHeight:1),node=event.target;
  // Let an inner list or the popup consume its own scroll before the score.
  while(node&&root.contains(node)){if(canScroll(node,delta))return;if(node===root)break;node=node.parentElement;}
  var host=typeof options.scrollHost==='function'?options.scrollHost():options.scrollHost||root;
  var paper=host&&host.querySelector('.huwabc-page-viewport,.bb-notes');
  if(paper&&canScroll(paper,delta)){paper.scrollTop+=delta;event.preventDefault();}
 }
 var touch=null;
 function touchStart(event){
  var point=event.touches&&event.touches.length===1&&event.touches[0];
  touch=point?{id:point.identifier,x:point.clientX,y:point.clientY}:null;
 }
 function touchMove(event){
  if(!touch)return;
  var point=event.touches&&event.touches.length===1&&event.touches[0];
  if(!point||point.identifier!==touch.id||event.ctrlKey){touch=null;return;}
  var dx=touch.x-point.clientX,dy=touch.y-point.clientY;
  touch.x=point.clientX;touch.y=point.clientY;contain(event,dx,dy);
 }
 function touchEnd(){touch=null;}
 d.addEventListener('pointerdown',pointer,true);root.addEventListener('wheel',wheel,{passive:false});
 if(options.containScroll){
  root.addEventListener('touchstart',touchStart,{passive:true});root.addEventListener('touchmove',touchMove,{passive:false});
  root.addEventListener('touchend',touchEnd);root.addEventListener('touchcancel',touchEnd);
 }
 return function(){
  d.removeEventListener('pointerdown',pointer,true);root.removeEventListener('wheel',wheel);
  if(options.containScroll){root.removeEventListener('touchstart',touchStart);root.removeEventListener('touchmove',touchMove);root.removeEventListener('touchend',touchEnd);root.removeEventListener('touchcancel',touchEnd);}
 };
};
})();
