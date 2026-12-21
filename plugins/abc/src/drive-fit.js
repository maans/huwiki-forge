/*\
title: $:/plugins/huwiki/abc/drive-fit.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
function ratioFor(id){
 var raw=typeof $tw!=='undefined'&&$tw.wiki&&$tw.wiki.getTiddlerText('$:/config/huwiki/abc/DrivePdfRatios','{}');
 try{var ratio=Number((JSON.parse(raw||'{}'))[id]);return ratio>0&&ratio<5?ratio:1.415;}catch(ignore){return 1.415;}
}
exports.fit=function(frame,url){
 var match=String(url||'').match(/\/d\/([^/]+)/),ratio=ratioFor(match?match[1]:'');
 var host=frame.parentElement,win=frame.ownerDocument.defaultView;
 var stage=frame.closest&&frame.closest('.huwrep-book-stage'),observer,pending=0,disposed=false;
 function size(){
  if(!host||!host.clientWidth)return;
  var viewport=win.visualViewport?win.visualViewport.height:win.innerHeight;
  var full=stage&&stage.closest('.huwrep-book-fullscreen');
  var top=frame.getBoundingClientRect().top;
  var limit=viewport-Math.max(12,Math.min(top,viewport*.23))-12;
  if(full&&stage.clientHeight)limit=Math.min(limit,stage.getBoundingClientRect().bottom-top-6);
  var height=Math.max(160,Math.floor(limit)),chrome=88;
  var width=Math.max(1,Math.min(host.clientWidth,Math.floor((height-chrome)/ratio)));
  var nextWidth=width+'px',nextHeight=Math.ceil(width*ratio+chrome)+'px';
  if(frame.style.width!==nextWidth)frame.style.width=nextWidth;
  if(frame.style.height!==nextHeight)frame.style.height=nextHeight;
 }
 frame.style.cssText='display:block;border:0;margin:0 auto;min-height:0;min-width:0;max-width:100%;flex:0 0 auto;align-self:center;background:white';
 size();
 function schedule(){if(disposed||pending)return;pending=win.requestAnimationFrame(function(){pending=0;if(!disposed&&frame.isConnected)size();});}
 if(win.ResizeObserver&&host){observer=new win.ResizeObserver(schedule);observer.observe(host);if(stage&&stage!==host)observer.observe(stage);}
 win.addEventListener('resize',schedule);
 if(win.visualViewport)win.visualViewport.addEventListener('resize',schedule);
 return function(){disposed=true;if(pending)win.cancelAnimationFrame(pending);if(observer)observer.disconnect();win.removeEventListener('resize',schedule);if(win.visualViewport)win.visualViewport.removeEventListener('resize',schedule);};
};
})();
