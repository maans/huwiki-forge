/*\
title: $:/plugins/huwiki/repertoire/recording-player.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
function audioSource(value){
 var src=String(value||'').trim();
 if(/[\u0000-\u001f\u007f\\]/.test(src))return '';
 return /^https:\/\/[^\s\/?#@]+(?:[\/?#]|$)/i.test(src)||/^\.\//.test(src)||/^\/(?!\/)/.test(src)||/^data:audio\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(src)?src:'';
}
exports.mount=function(host,options){
 options=options||{};
 var doc=host.ownerDocument,clip=options.recording||{},closed=false,media=null,failed=null;
 function el(tag,cls,text){var n=doc.createElement(tag);n.className=cls||'';if(text)n.textContent=text;return n;}
 var wrapper=el('section','huwrep-recording'),title=String(options.title||clip.title||'Optagelse');
 wrapper.setAttribute('aria-label','Optagelse · '+title);
 wrapper.appendChild(el('h2','huwrep-recording-heading',clip.mediaType==='video'?'Se øvevideoen':'Lyt til optagelsen'));
 if(clip.title&&clip.title!==title)wrapper.appendChild(el('p','huwrep-recording-title',clip.title));
 if(clip.note)wrapper.appendChild(el('p','huwrep-muted',clip.note));
 var status=el('p','huwrep-muted huwrep-recording-status'),openUrl='';
 status.setAttribute('role','status');status.hidden=true;
 if(clip.kind==='drive'&&/^[A-Za-z0-9_-]{10,200}$/.test(String(clip.id||''))){
  var base='https://drive.google.com/file/d/'+clip.id,resourceKey=String(clip.resourceKey||''),query=/^[A-Za-z0-9_-]{1,200}$/.test(resourceKey)?'?resourcekey='+resourceKey:'';
  media=el('iframe','huwrep-recording-frame');
  media.src=base+'/preview'+query;media.title=title+' · Optagelse';
  media.setAttribute('loading','eager');media.setAttribute('allow','autoplay; encrypted-media; fullscreen');
  if(clip.mediaType==='video'){media.setAttribute('allowfullscreen','');media.style.height='auto';media.style.aspectRatio='16 / 9';media.style.minHeight='200px';}
  media.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
  openUrl=base+'/view'+query;
 }else if(clip.kind==='audio'){
  var src=audioSource(clip.src),local=audioSource(clip.localSrc),win=doc.defaultView||{};
  if(local&&!/^\.\//.test(local))local='';
  if(src||local){
   media=el('audio','huwrep-recording-audio');media.controls=true;media.preload='none';
   media.setAttribute('aria-label',title+' · Optagelse');
   var usingLocal=!!(local&&win.location&&win.location.protocol==='file:');
   media.src=usingLocal?local:src||local;openUrl=src||local;
   failed=function(){
    if(closed)return;
    if(usingLocal&&src&&src!==local){usingLocal=false;media.src=src;if(media.load)media.load();return;}
    status.textContent='Optagelsen kunne ikke afspilles.'+(openUrl&&!/^data:/i.test(openUrl)?' Prøv at åbne den med linket.':'');status.hidden=false;
   };
   media.addEventListener('error',failed);
  }
 }
 if(media)wrapper.appendChild(media);
 else {status.textContent='Optagelsen kunne ikke åbnes.';status.hidden=false;}
 if(openUrl&&!/^data:/i.test(openUrl)){
  var link=el('a','huwrep-button huwrep-recording-link','Åbn optagelsen ↗');
  link.href=openUrl;link.target='_blank';link.rel='noopener noreferrer';wrapper.appendChild(link);
 }
 var versions=Array.isArray(clip.versions)?clip.versions.filter(function(version){return /^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]{10,200}\/view(?:\?resourcekey=[A-Za-z0-9_-]{1,200})?$/.test(String(version&&version.url||''));}):[];
 if(versions.length){
  var alternatives=el('details','huwrep-recording-versions'),list=el('ul','');
  alternatives.appendChild(el('summary','','Andre versioner'));
  versions.forEach(function(version){var item=el('li',''),link=el('a','',String(version.title||'Anden optagelse'));link.href=version.url;link.target='_blank';link.rel='noopener noreferrer';item.appendChild(link);list.appendChild(item);});
  alternatives.appendChild(list);wrapper.appendChild(alternatives);
 }
 wrapper.appendChild(status);host.appendChild(wrapper);
 return {element:wrapper,destroy:function(){
  if(closed)return;closed=true;
  if(media&&clip.kind==='drive')media.src='about:blank';
  if(media&&clip.kind==='audio'){
   if(failed)media.removeEventListener('error',failed);
   if(media.pause)media.pause();media.removeAttribute('src');if(media.load)media.load();
  }
  wrapper.remove();
 }};
};
})();
