/*\
title: $:/plugins/huwiki/abc/selection-popover.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var I18n=require('$:/plugins/huwiki/abc/i18n.js');
exports.mount=function(host,controls,opts){
 opts=opts||{};var doc=host.ownerDocument,win=doc.defaultView,parent=controls.parentNode,next=controls.nextSibling;
 var placeholder=doc.createElement('div'),box=doc.createElement('section'),head=doc.createElement('header');
 // Fixed editing means a stable place in the document below the ABC source.
 // Keep explicitly chosen follow mode; migrate the old ambiguous fixed value.
 var saved=opts.state&&opts.state.get('inspectorPlacement',''),mode=['follow','pinned','inline'].indexOf(saved)>=0?saved:'inline';
 if(saved==='fixed'&&opts.state)opts.state.set('inspectorPlacement','inline');
 var fixed=opts.state&&opts.state.get('inspectorPosition',null),opened=false,closed=false,target=null,frame=0,lastPosition=null,needsReveal=false,drag=null;
 if(!fixed||!Number.isFinite(fixed.left)||!Number.isFinite(fixed.top))fixed=null;
 function tr(da,en){return I18n.language(opts.wiki)==='da'?da:en;}
 function bounds(){var v=win.visualViewport;return {left:v?v.offsetLeft:0,top:v?v.offsetTop:0,width:v?v.width:win.innerWidth,height:v?v.height:win.innerHeight};}
 box.className='huwabc-inspector';box.hidden=true;box.setAttribute('role','region');head.className='huwabc-inspector-head';
 var heading=doc.createElement('strong');head.appendChild(heading);
 var placement=doc.createElement('select');placement.className='huwabc-inspector-placement huwabc-select';placement.setAttribute('aria-label',tr('Editorens placering','Editor placement'));
 [['inline','Fast under ABC-feltet','Fixed below ABC source'],['follow','Flydende · følg markeringen','Floating · follow selection'],['pinned','Flydende · fast på skærmen','Floating · fixed on screen']].forEach(function(p){var o=doc.createElement('option');o.value=p[0];o.textContent=tr(p[1],p[2]);placement.appendChild(o);});
 head.appendChild(placement);
 var close=doc.createElement('button');close.type='button';close.className='huwabc-btn huwabc-inspector-close';close.textContent=tr('Luk','Close');head.appendChild(close);
 controls.insertBefore(head,controls.firstChild);host.appendChild(box);placeholder.className='huwabc-inspector-placeholder';placeholder.setAttribute('aria-hidden','true');
 function sync(){placement.value=mode;var text=mode==='follow'?tr('Redigering · følger markering','Editing · follows selection'):mode==='pinned'?tr('Redigering · fast på skærmen','Editing · fixed on screen'):tr('Redigering · fast under ABC-feltet','Editing · fixed below ABC source');heading.textContent=text;box.setAttribute('aria-label',text);head.title=mode==='inline'?'':tr('Træk i overskriften for at placere kortet frit.','Drag the heading to position the card.');controls.setAttribute('data-editor-placement',mode);close.hidden=!opened;}
 function setMode(value){mode=value;if(opts.state)opts.state.set('inspectorPlacement',mode);lastPosition=null;sync();if(mode==='inline')restore();else if(target&&target.isConnected)show(target);position(true);}
 function restore(){if(!opened)return;opened=false;box.hidden=true;if(next&&next.parentNode===parent)parent.insertBefore(controls,next);else parent.appendChild(controls);placeholder.remove();lastPosition=null;sync();}
 placement.addEventListener('change',function(){if(placement.value==='pinned'&&lastPosition){fixed={left:lastPosition.left,top:lastPosition.top};if(opts.state)opts.state.set('inspectorPosition',fixed);}setMode(placement.value);});
 close.addEventListener('click',function(){if(opts.cancel)opts.cancel();hide();if(opts.focus)opts.focus();});
 function reveal(top,v){if(!needsReveal||mode!=='follow'||v.width>=700||!target)return;needsReveal=false;var r=target.getBoundingClientRect(),delta=r.bottom-(top-12),n=target.parentElement;if(delta<=0)return;while(n&&n!==doc.body&&delta>1){var st=win.getComputedStyle(n);if(/auto|scroll/.test(st.overflowY)&&n.scrollHeight>n.clientHeight+1){var before=n.scrollTop;n.scrollTop=Math.max(0,before+delta);delta-=n.scrollTop-before;}n=n.parentElement;}if(delta>1)win.scrollBy(0,delta);}
 function position(force){
  if(!opened||closed||drag)return;var v=bounds(),width=Math.min(440,v.width-24);box.style.width=width+'px';
  if(mode==='pinned'){
   // Fixed editing never measures or follows the selected SVG. Grow the card
   // into its own scroll area instead of moving its top edge when fields change.
   if(!fixed)fixed={left:v.left+v.width-width-18,top:v.top+80};
   var left=Math.max(v.left+8,Math.min(fixed.left,v.left+v.width-width-8));
   var top=Math.max(v.top+8,Math.min(fixed.top,v.top+v.height-Math.min(120,v.height-16)-8));
   box.style.maxHeight=Math.max(0,Math.min(Math.max(120,Math.floor(v.height*.62)),v.top+v.height-top-8))+'px';
   box.style.left=Math.round(left)+'px';box.style.top=Math.round(top)+'px';lastPosition={left:left,top:top};box.setAttribute('data-placement','pinned');return;
  }
  box.style.maxHeight=Math.max(120,Math.floor(v.height*.62))+'px';
  var r=target&&target.isConnected?target.getBoundingClientRect():null,w=box.getBoundingClientRect().width,h=box.getBoundingClientRect().height,left,top;
  var typing=box.contains(doc.activeElement)&&doc.activeElement.matches('input,textarea,select,[contenteditable]');
  if(typing&&lastPosition&&!force){left=lastPosition.left;top=lastPosition.top;}
  else if(r&&(r.width||r.height)){var staff=target.closest('.abcjs-staff-wrapper,.huwabc-tabs-only'),sr=staff?staff.getBoundingClientRect():r;left=r.left+r.width/2-w/2;
   top=v.width<700?v.top+v.height-h-12:sr.bottom+h+8<=v.top+v.height-12?sr.bottom+8:sr.top-h-8>=v.top+12?sr.top-h-8:v.top+v.height-h-12;
  }else if(lastPosition){left=lastPosition.left;top=lastPosition.top;}else return;
  left=Math.max(v.left+8,Math.min(left,v.left+v.width-w-8));top=Math.max(v.top+8,Math.min(top,v.top+v.height-h-8));box.style.left=Math.round(left)+'px';box.style.top=Math.round(top)+'px';lastPosition={left:left,top:top};box.setAttribute('data-placement',mode==='pinned'?'pinned':v.width<700?'bottom':'selection');reveal(top,v);
 }
 function schedule(){if(!frame)frame=win.requestAnimationFrame(function(){frame=0;position(false);});}
 function show(node){if(closed||!node)return;needsReveal=!opened||node!==target;target=node;if(mode==='inline'){sync();return;}
  var first=!opened;
  if(first){var r=controls.getBoundingClientRect(),style=win.getComputedStyle(controls);placeholder.style.height=r.height+'px';placeholder.style.marginTop=style.marginTop;placeholder.style.marginBottom=style.marginBottom;parent.insertBefore(placeholder,controls);box.appendChild(controls);opened=true;box.hidden=false;lastPosition=null;}sync();if(first||mode==='follow')position(false);
 }
 function hide(){restore();target=null;}
 function key(e){if(e.key!=='Escape'||e.isComposing||!controls.contains(e.target)&&!(opened&&host.contains(e.target)))return;e.preventDefault();e.stopImmediatePropagation();if(opts.cancel)opts.cancel();hide();if(opts.focus)opts.focus();}
 head.addEventListener('pointerdown',function(e){if(!opened||e.button!==0||e.target.closest('button,select,input'))return;var r=box.getBoundingClientRect();e.preventDefault();e.stopPropagation();mode='pinned';fixed={left:r.left,top:r.top};sync();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};head.setPointerCapture(e.pointerId);});
 head.addEventListener('pointermove',function(e){if(!drag||e.pointerId!==drag.id)return;var v=bounds(),r=box.getBoundingClientRect();fixed={left:Math.max(v.left+8,Math.min(drag.left+e.clientX-drag.x,v.left+v.width-r.width-8)),top:Math.max(v.top+8,Math.min(drag.top+e.clientY-drag.y,v.top+v.height-r.height-8))};box.style.left=fixed.left+'px';box.style.top=fixed.top+'px';lastPosition=fixed;});
 function end(e){if(!drag||e.pointerId!==drag.id)return;drag=null;if(head.hasPointerCapture(e.pointerId))head.releasePointerCapture(e.pointerId);if(!fixed)fixed=lastPosition;if(opts.state){opts.state.set('inspectorPlacement','pinned');opts.state.set('inspectorPosition',fixed);}position(true);}
 head.addEventListener('pointerup',end);head.addEventListener('pointercancel',end);
 function resized(){needsReveal=true;schedule();}
 function followed(){if(mode==='follow'&&opened)schedule();}
 host.addEventListener('keydown',key,true);doc.addEventListener('scroll',followed,true);win.addEventListener('resize',resized);
 if(win.visualViewport){win.visualViewport.addEventListener('resize',resized);win.visualViewport.addEventListener('scroll',resized);}
 var observer=typeof ResizeObserver==='function'?new ResizeObserver(followed):null;if(observer)observer.observe(box);sync();
 return {show:show,hide:hide,visible:function(){return opened;},placement:function(){return mode;},element:box,contains:function(n){return controls.contains(n);},refresh:function(node){if(node)target=node;followed();},
 destroy:function(){if(closed)return;hide();closed=true;if(frame)win.cancelAnimationFrame(frame);if(observer)observer.disconnect();host.removeEventListener('keydown',key,true);doc.removeEventListener('scroll',followed,true);win.removeEventListener('resize',resized);if(win.visualViewport){win.visualViewport.removeEventListener('resize',resized);win.visualViewport.removeEventListener('scroll',resized);}head.remove();box.remove();}};
};
})();
