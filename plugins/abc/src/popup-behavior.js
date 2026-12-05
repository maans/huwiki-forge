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
 function wheel(event){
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
 d.addEventListener('pointerdown',pointer,true);root.addEventListener('wheel',wheel,{passive:false});
 return function(){d.removeEventListener('pointerdown',pointer,true);root.removeEventListener('wheel',wheel);};
};
})();
