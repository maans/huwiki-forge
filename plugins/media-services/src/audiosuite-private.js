/*\
title: $:/plugins/huwiki/media-services/audiosuite-private.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Runs AudioSuite's own waveform editor (MIT, Thomas E. Tuoti) on a private
// recording. Upstream code is unchanged; this subclass closes two paths:
//  - transcription, which upstream sends straight to a provider with a key
//    stored in the wiki. It stays off until it can go through ForgeShare Vault.
//  - whole-second rounding of regions, which is too coarse for music.
// The temporary object URL is passed as an attribute and never saved.
const CACHE='$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/audio-cache.js';
const EDITOR='$:/plugins/NoteStreams/AudioSuite/js/waveform-editor/waveform-editor-widget.js';
// Upstream sizes frame and canvas alike, so its own padding cuts off the end handle.
const FRAME=14;
const round=n=>Math.round(Math.max(0,Number(n)||0)*1000)/1000;
function timecode(seconds){
 const ms=Math.round(seconds*1000),pad=(n,w)=>String(n).padStart(w,'0');
 const h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
 return (h?h+':'+pad(m,2):String(m))+':'+pad(s,2)+'.'+pad(ms%1000,3);
}
function open(host,{wiki,execute,writeTiddler,src,sourceTitle,regionTitle,duration=0,width,english=false}={}){
 if(typeof execute!=='function'||typeof writeTiddler!=='function'||typeof src!=='string'||!src.startsWith('blob:')||!sourceTitle||!regionTitle||regionTitle===sourceTitle||regionTitle.startsWith('$:/'))throw Error('Invalid AudioSuite setup');
 const existing=wiki.getTiddler(regionTitle);
 if(existing&&existing.fields['audio-source-title']!==sourceTitle)throw Error('Region title is already used by another tiddler');
 const Editor=execute(EDITOR)['waveform-editor'],cache=execute(CACHE);
 function PrivateEditor(node,options){Editor.call(this,node,options);}
 PrivateEditor.prototype=Object.create(Editor.prototype);
 PrivateEditor.prototype.constructor=PrivateEditor;
 const off=english?'Transcription is off until it runs through ForgeShare.':'Transskription er slået fra, indtil den kører gennem ForgeShare.';
 // Block every network path, not only the button.
 for(const name of ['_transcribeRegion','_transcribeFallbackFetch','_sendAudioToWhisper','_sendWavToWhisper','_sendMp3BlobToWhisper'])
  PrivateEditor.prototype[name]=function(){this._showTranscribeStatus(off,'info');};
 PrivateEditor.prototype._editTranscription=text=>Promise.resolve(text);
 PrivateEditor.prototype._persistTimes=function(){
  const start=round(this.attrStartTime),end=round(this.attrEndTime);
  if(end<start)return;
  const old=wiki.getTiddler(regionTitle);
  this._lastPersistTime=Date.now();this.attrStartTime=start;this.attrEndTime=end;
  writeTiddler({...(old?old.fields:{text:''}),title:regionTitle,'audio-source-title':sourceTitle,
   'start-seconds':String(start),'end-seconds':String(end),'start-timecode':timecode(start),'end-timecode':timecode(end)});
 };
 const f=existing?existing.fields:{},value=v=>({type:'string',value:String(v)});
 const end=Number(f['end-seconds'])||duration||0;
 const widget=new PrivateEditor({type:'waveform-editor',children:[],attributes:{
  'audio-source':value(src),startTime:value(Number(f['start-seconds'])||0),endTime:value(end),tiddler:value(regionTitle),
  width:value(Math.max(240,Math.floor(width||host.clientWidth||600)-FRAME))}},{wiki,document:host.ownerDocument});
 widget.render(host,null);
 if(widget.domNode)widget.domNode.style.width=widget.attrWidth+FRAME+'px';
 if(widget._transcribeBtn){widget._transcribeBtn.disabled=true;widget._transcribeBtn.title=off;}
 let closed=false;
 return Object.freeze({widget,destroy(){
  if(closed)return;
  closed=true;
  // Upstream caches decoded audio by URL for the page's lifetime. A decode that
  // is still running would store it again, so drop it afterwards as well.
  const drop=()=>{if(cache.waveformCache)delete cache.waveformCache[src];},running=cache.getFetchPromise(src);
  widget.removeChildDomNodes();drop();
  if(running)Promise.resolve(running).catch(()=>{}).then(drop);
 }});
}
exports.open=open;exports.timecode=timecode;
})();
