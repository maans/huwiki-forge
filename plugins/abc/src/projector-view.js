/*\
title: $:/plugins/huwiki/abc/projector-view.js
type: application/javascript
module-type: widget
\*/
(function(){
'use strict';
var Widget=require('$:/core/modules/widgets/widget.js').widget;
var Projector=require('$:/plugins/huwiki/abc/projector.js');
var ProjectorView=function(parseTreeNode,options){this.initialise(parseTreeNode,options);};
ProjectorView.prototype=new Widget();
ProjectorView.prototype.render=function(parent,nextSibling){
 this.parentDomNode=parent;this.computeAttributes();this.execute();
 var host=this.document.createElement('div');host.className='huwabc-projector-output';
 var state=Projector.readState(this.wiki,this.stateTitle);
 var slide=state&&state.slides&&state.slides[state.index];
 if(slide&&/^[A-Za-z0-9_-]{10,200}$/.test(slide.driveId||'')&&!state.blank&&!state.pause){
  var audio=this.document.createElement('iframe');
  audio.src='https://drive.google.com/file/d/'+slide.driveId+'/preview';
  audio.title=slide.label;audio.allow='encrypted-media; fullscreen';audio.referrerPolicy='strict-origin-when-cross-origin';
  audio.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;background:#111';host.appendChild(audio);
 }else if(slide&&/^[A-Za-z0-9_-]{11}$/.test(slide.youtubeId||'')&&!state.blank&&!state.pause){
  var frame=this.document.createElement('iframe'),start=Math.max(0,Math.floor(slide.start)||0);
  frame.src=(slide.signedPlayer===true?'https://www.youtube.com/embed/':'https://www.youtube-nocookie.com/embed/')+slide.youtubeId+'?autoplay=1&playsinline=1&rel=0&start='+start;
  frame.title=slide.label;frame.allow='autoplay; encrypted-media; fullscreen';frame.allowFullscreen=true;
  frame.referrerPolicy='strict-origin-when-cross-origin';frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;background:#000';host.appendChild(frame);
 }else Projector.renderSlide(host,state&&state.slides[state.index],{wiki:this.wiki,blank:!!(state&&state.blank),pause:!!(state&&state.pause),pauseSlide:state&&state.pauseSlide,title:state&&state.title,activeLine:state&&state.activeLine,language:state&&state.language||'da'});
 parent.insertBefore(host,nextSibling);this.domNodes.push(host);
};
ProjectorView.prototype.execute=function(){this.stateTitle=this.getAttribute('state',Projector.STATE_TITLE);};
ProjectorView.prototype.refresh=function(changedTiddlers){
 var changedAttributes=this.computeAttributes();
 if(changedAttributes.state||changedTiddlers[this.stateTitle]){this.refreshSelf();return true;}
 return false;
};
exports['huwabc-projector-view']=ProjectorView;
})();
