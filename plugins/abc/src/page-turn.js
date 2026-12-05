/*\
title: $:/plugins/huwiki/abc/page-turn.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// All input methods use the same boundary decision. The book owns its set order.
exports.mount=function(container,surface,options){
 var doc=surface.ownerDocument,win=doc.defaultView,book=options.book,da=options.language!=='en';
 var layer=doc.createElement('div'),timer=0,frame=0,touch=null,ignoreClickUntil=0,closed=false;
 layer.className='huwabc-turn-layer';
 container.classList.add('huwabc-turn-host');surface.classList.add('huwabc-turn-surface');
 container.appendChild(layer);
 function destination(delta){
  if(options.ready&&!options.ready())return null;
  if(options.canStep(delta))return {song:false,label:delta<0?(da?'Forrige side':'Previous page'):(da?'Næste side':'Next page')};
  var title=book&&book.adjacent(delta);
  if(title)return {song:true,label:(delta<0?(da?'Forrige nummer':'Previous song'):(da?'Næste nummer':'Next song'))+' · '+title};
  return null;
 }
 function turn(delta){
  if(closed)return false;
  var target=destination(delta);if(!target)return false;
  var changed=target.song?book.change(delta):options.step(delta);
  if(!closed)refresh();return changed!==false;
 }
 function button(delta){
  var b=doc.createElement('button');b.className='huwabc-turn-button huwabc-turn-'+(delta<0?'prev':'next');b.type='button';
  b.addEventListener('click',function(event){event.stopPropagation();turn(delta);});
  layer.appendChild(b);return b;
 }
 var previous=button(-1),next=button(1);
 function update(b,delta){
  var target=destination(delta);if(b.hidden!==!target)b.hidden=!target;
  if(target&&b.title!==target.label){b.title=target.label;b.setAttribute('aria-label',target.label);b.textContent=target.song?(delta<0?'⇤':'⇥'):(delta<0?'‹':'›');}
 }
 function refresh(){
  update(previous,-1);update(next,1);
  surface.classList.toggle('huwabc-turn-pan-y',(!options.swipe||options.swipe())&&!(previous.hidden&&next.hidden));
 }
 // Scores can extend far below the fold or be scrolled inside a music stand.
 // Centre the buttons on the portion the musician can actually see.
 function position(){
  frame=0;if(closed)return;
  var area=surface.getBoundingClientRect(),host=container.getBoundingClientRect();
  var top=Math.max(0,host.top,area.top),bottom=Math.min(win.innerHeight,host.bottom,area.bottom);
  var left=Math.max(0,host.left,area.left),right=Math.min(win.innerWidth,host.right,area.right);
  layer.style.top=((top+bottom)/2-host.top+container.scrollTop-container.clientTop)+'px';
  layer.style.left=(left-host.left+container.scrollLeft-container.clientLeft)+'px';
  layer.style.width=Math.max(0,right-left)+'px';
 }
 function reposition(){if(!frame&&(layer.hasAttribute('data-visible')||layer.contains(doc.activeElement)))frame=win.requestAnimationFrame(position);}
 function reveal(){
  if(closed)return;
  if(!layer.hasAttribute('data-visible'))position();
  layer.setAttribute('data-visible','');
  win.clearTimeout(timer);timer=win.setTimeout(function(){layer.removeAttribute('data-visible');},2300);
 }
 function pointerMoved(e){if(e.pointerType!=='touch')reveal();}
 function start(e){
  if(e.touches.length!==1||options.swipe&&!options.swipe()||e.target.closest('button,input,select,textarea,a[href],[contenteditable="true"]')){touch=null;return;}
  var t=e.touches[0];touch={id:t.identifier,x:t.clientX,y:t.clientY};
 }
 function cancel(){touch=null;}
 function end(e){
  if(!touch||e.touches.length){cancel();return;}
  var t=Array.from(e.changedTouches).find(function(p){return p.identifier===touch.id;});
  if(!t){cancel();return;}
  var dx=t.clientX-touch.x,dy=t.clientY-touch.y;cancel();
  if(Math.abs(dx)<60||Math.abs(dx)<1.6*Math.abs(dy))return;
  if(destination(dx<0?1:-1)){
   if(e.cancelable)e.preventDefault();
   ignoreClickUntil=Date.now()+550;turn(dx<0?1:-1);
  }
 }
 function click(e){if(Date.now()<ignoreClickUntil){e.preventDefault();e.stopImmediatePropagation();}else reveal();}
 surface.addEventListener('pointermove',pointerMoved,{passive:true});
 surface.addEventListener('click',click,true);
 surface.addEventListener('touchstart',start,{passive:true});
 surface.addEventListener('touchcancel',cancel);
 surface.addEventListener('touchend',end,{passive:false});
 layer.addEventListener('pointermove',pointerMoved,{passive:true});layer.addEventListener('focusin',reveal);
 win.addEventListener('scroll',reposition,true);win.addEventListener('resize',reposition);
 refresh();
 return {turn:turn,refresh:refresh,destroy:function(){
  closed=true;win.clearTimeout(timer);if(frame)win.cancelAnimationFrame(frame);
  win.removeEventListener('scroll',reposition,true);win.removeEventListener('resize',reposition);
  surface.removeEventListener('pointermove',pointerMoved);surface.removeEventListener('click',click,true);
  surface.removeEventListener('touchstart',start);surface.removeEventListener('touchend',end);surface.removeEventListener('touchcancel',cancel);
  surface.classList.remove('huwabc-turn-surface','huwabc-turn-pan-y');container.classList.remove('huwabc-turn-host');layer.remove();
 }};
};
})();
