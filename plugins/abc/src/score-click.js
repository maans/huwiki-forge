/*\
title: $:/plugins/huwiki/abc/score-click.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';

// Listen for the browser's completed click. A finger moving across the score
// can still produce a click after a drag, especially on a horizontal staff.
exports.bind=function(surface,activate){
 var pointer=null,blocked=false;
 function down(event){
  if(event.isPrimary===false){blocked=true;return;}
  blocked=event.button!==0;
  pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
 }
 function move(event){
  if(pointer&&pointer.id===event.pointerId&&Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>9)blocked=true;
 }
 function up(event){move(event);if(pointer&&pointer.id===event.pointerId)pointer=null;}
 function cancel(){pointer=null;blocked=true;}
 function click(event){
  if(event.defaultPrevented||event.button>0||event.detail>1||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(event.detail!==0&&blocked)return;
  if(!event.target.closest||event.target.closest('button,a[href],input,select,textarea,[contenteditable="true"]'))return;
  activate(event);
 }
 surface.addEventListener('pointerdown',down,true);
 surface.addEventListener('pointermove',move,true);
 surface.addEventListener('pointerup',up,true);
 surface.addEventListener('pointercancel',cancel,true);
 surface.addEventListener('click',click);
 return function(){
  surface.removeEventListener('pointerdown',down,true);
  surface.removeEventListener('pointermove',move,true);
  surface.removeEventListener('pointerup',up,true);
  surface.removeEventListener('pointercancel',cancel,true);
  surface.removeEventListener('click',click);
 };
};
})();
