/*\
title: $:/plugins/huwiki/abc/projector-view.js
type: application/javascript
module-type: widget
\*/
(function(){
'use strict';
var Widget=require('$:/core/modules/widgets/widget.js').widget;
var Youtube=require('$:/plugins/huwiki/abc/mini-youtube.js');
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
 }else if(slide&&/^[A-Za-z0-9_-]{11}$/.test(slide.youtubeId||'')){
  // The projector gets the one real iframe; local views become remotes.
  this.videoId=slide.youtubeId;
  parent.insertBefore(host,nextSibling);this.domNodes.push(host);
  this.video=Youtube.attach(host,{wiki:this.wiki,priority:3,clip:{id:slide.youtubeId,start:slide.start,title:slide.label},
   frameStyle:'display:block;width:100%;height:100vh;border:0;background:#000'});
  this.videoCover=this.document.createElement('div');
  this.videoCover.style.cssText='position:fixed;inset:0;z-index:2;background:#000';
  host.appendChild(this.videoCover);
  this.updateVideoCover(state,slide);
  return;
 }else Projector.renderSlide(host,state&&state.slides[state.index],{wiki:this.wiki,blank:!!(state&&state.blank),pause:!!(state&&state.pause),pauseSlide:state&&state.pauseSlide,title:state&&state.title,activeLine:state&&state.activeLine,language:state&&state.language||'da'});
 parent.insertBefore(host,nextSibling);this.domNodes.push(host);
};
ProjectorView.prototype.execute=function(){this.stateTitle=this.getAttribute('state',Projector.STATE_TITLE);};
ProjectorView.prototype.refresh=function(changedTiddlers){
 var changedAttributes=this.computeAttributes();
 if(changedAttributes.state||changedTiddlers[this.stateTitle]){
  var state=Projector.readState(this.wiki,this.stateTitle);
  var slide=state&&state.slides&&state.slides[state.index];
  if(this.video&&slide&&slide.youtubeId===this.videoId){this.updateVideoCover(state,slide);return true;}
  this.refreshSelf();return true;
 }
 return false;
};
ProjectorView.prototype.updateVideoCover=function(state,slide){
 var cover=this.videoCover,wasPaused=this.videoPaused;
 this.videoPaused=!!state.pause;
 if(this.videoPaused&&!wasPaused&&this.video)this.video.pause();
 cover.hidden=!state.blank&&!state.pause;
 if(!cover.hidden)Projector.renderSlide(cover,slide,{wiki:this.wiki,blank:!!state.blank,pause:!!state.pause,pauseSlide:state.pauseSlide,title:state.title,language:state.language||'da'});
};
ProjectorView.prototype.onDestroy=function(){
 if(this.video){this.video.destroy();this.video=null;this.videoId=null;this.videoCover=null;this.videoPaused=false;}
};
exports['huwabc-projector-view']=ProjectorView;
})();
