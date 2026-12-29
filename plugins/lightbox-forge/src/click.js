/*\
title: $:/plugins/huwiki/lightbox/click.js
type: application/javascript
module-type: startup

Opens Saq Imtiaz's lightbox with the images of a tiddler: by clicking one of them,
or with the message tm-huwiki-lightbox (param: tiddler title).
\*/
(function(){
'use strict';
exports.name='huwiki-lightbox-click';
exports.platforms=['browser'];
exports.after=['startup'];
exports.synchronous=true;
const OPEN='$:/plugins/tiddlywiki/lightbox/globals';
const OUTSIDE='a,button,label,summary,[contenteditable],.no-lightbox,.tc-lightbox,.tc-photo-gallery,.tc-edit-texteditor,.tc-tiddler-edit-frame,.tc-tiddler-controls,.tc-titlebar,.tc-tags-wrapper';
const usable=img=>img&&typeof img.huwikiImage==='string'&&img.huwikiImage&&!img.closest(OUTSIDE)&&!img.huwikiImage.includes(']]');
function group(img){
 const body=img.closest('.tc-tiddler-body')||img.closest('.tc-tiddler-frame');
 return body?Array.from(body.querySelectorAll('img')).filter(usable):[];
}
function options(wiki){
 const get=(name,otherwise)=>wiki.getTiddlerText('$:/config/huwiki/lightbox/'+name,otherwise).trim();
 return {buttons:get('buttons','fullscreen zoom-out zoom-in'),autohide:get('autohide','no'),theme:get('theme','dark'),captionFilter:get('caption-filter','')};
}
function open(wiki,images,start){
 if(!images.length||!wiki.getTiddler(OPEN))return false;
 const unique=[...new Set(images)],list=$tw.utils.stringifyList(unique),o=options(wiki);
 $tw.rootWidget.invokeActionString('\\import '+OPEN+'\n<$transclude $variable="lightbox-open" images=<<huwiki-images>> startIndex=<<huwiki-start>> buttons=<<huwiki-buttons>> autohide=<<huwiki-autohide>> theme=<<huwiki-theme>> captionFilter=<<huwiki-caption>>/>',$tw.rootWidget,null,
  {'huwiki-images':list,'huwiki-start':String(Math.max(0,unique.indexOf(start))+1),'huwiki-buttons':o.buttons,'huwiki-autohide':o.autohide,'huwiki-theme':o.theme,'huwiki-caption':o.captionFilter});
 return true;
}
exports.startup=function(){
 const wiki=$tw.wiki,on=()=>wiki.getTiddlerText('$:/config/huwiki/lightbox/click','yes').trim()==='yes'&&!!wiki.getTiddler(OPEN);
 const find=event=>event.target&&event.target.tagName==='IMG'&&on()&&usable(event.target)&&group(event.target).includes(event.target)?event.target:null;
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const img=find(event);if(!img)return;
  if(open(wiki,group(img).map(x=>x.huwikiImage),img.huwikiImage))event.preventDefault();
 });
 document.addEventListener('mouseover',event=>{const img=find(event);if(img)img.classList.add('huwiki-zoomable');});
 $tw.rootWidget.addEventListener('tm-huwiki-lightbox',event=>{
  const title=event.param||event.tiddlerTitle,frame=Array.from(document.querySelectorAll('.tc-tiddler-frame')).find(x=>x.getAttribute('data-tiddler-title')===title);
  const first=frame&&Array.from(frame.querySelectorAll('.tc-tiddler-body img')).find(usable);
  if(first)open(wiki,group(first).map(x=>x.huwikiImage),first.huwikiImage);
  return false;
 });
};
})();
