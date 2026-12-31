/*\
title: $:/plugins/huwiki/abc/tune-family-startup.js
type: application/javascript
module-type: startup
\*/
(function(){
'use strict';
exports.name='huwiki-abc-tune-family';
exports.platforms=['browser'];
exports.after=['startup'];
exports.before=['render'];
exports.synchronous=true;
exports.startup=function(){
 var Family=require('$:/plugins/huwiki/abc/tune-family.js'),original=$tw.utils.makeDraggable;
 $tw.rootWidget.addEventListener('huwabc-show-under',function(event){
  var p=event.paramObject||{};if(p.tune)Family.showUnder($tw.wiki,p.tune,event.param||'');return false;
 });
 $tw.rootWidget.addEventListener('huwabc-download-tune',function(event){
  var title=event.param||event.tiddlerTitle,da=$tw.wiki.getTiddlerText('$:/language','').indexOf('$:/languages/da')===0,logger=new $tw.utils.Logger('ABC');
  Family.pack($tw.wiki,title).then(function(text){
   var a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.href=url;a.download=title.replace(/[\/\\:*?"<>|]+/g,'-')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},60000);
  }).catch(function(){logger.alert(da?'Nummeret kunne ikke hentes.':'The tune could not be downloaded.');});return false;
 });
 if(!original||original.huwabcWholeTune)return;
 $tw.utils.makeDraggable=function(options){
  original.call(this,options);
  if(!options.domNode||!options.domNode.addEventListener)return;
  options.domNode.addEventListener('dragstart',function(event){
   var data=event.dataTransfer;if(!data||$tw.dragInProgress!==options.domNode||!options.widget)return;
   try{
    var whole=Family.complete(options.widget.wiki,data.getData('text/vnd.tiddler'));if(!whole)return;
    data.setData('text/vnd.tiddler',whole);data.setData('text/x-moz-url','data:text/vnd.tiddler,'+encodeURIComponent(whole));
    if(!$tw.browser.isMobileChrome)data.setData('URL','data:text/vnd.tiddler,'+encodeURIComponent(whole));
   }catch(error){/* the tune itself is still dragged */}
  },false);
 };
 $tw.utils.makeDraggable.huwabcWholeTune=true;
};
})();
