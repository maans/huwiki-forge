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
 return /^https:\/\/[^\s\/?#@]+(?:[\/?#]|$)/i.test(src)||/^\.\//.test(src)||/^\/(?!\/)/.test(src)||/^blob:/.test(src)||/^data:audio\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(src)?src:'';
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
 var optimized=null,DriveFile=clip.file&&options.wiki?require('$:/plugins/huwiki/repertoire/model.js').driveFile:null;
 if(clip.file&&DriveFile&&DriveFile.uses(doc.defaultView,options.wiki,clip.file)){
  // A file tiddler on Drive, fetched by TiddlyDock
  var view=doc.defaultView,film=clip.mediaType==='video',element=el(film?'video':'audio',film?'huwrep-media-single-video':'huwrep-recording-audio'),get=el('button','huwrep-button','▶ Hent og afspil · '+DriveFile.megabytes(options.wiki,clip.file)),address='';
  element.controls=true;element.setAttribute('playsinline','');element.setAttribute('aria-label',title+' · Optagelse');element.hidden=true;get.type='button';wrapper.append(get,element);
  var bring=function(play){
   get.hidden=true;status.hidden=false;status.textContent='Henter optagelsen fra Drev …';
   DriveFile.load(view,options.wiki,clip.file).then(function(blob){
    if(closed)return;status.hidden=true;address=view.URL.createObjectURL(blob);element.src=address;element.hidden=false;
    if(play){var p=element.play();if(p&&p.catch)p.catch(function(){});}
   },function(){if(closed)return;status.textContent=DriveFile.why();get.hidden=false;});
  };
  get.addEventListener('click',function(){bring(true);});
  if(DriveFile.ready(options.wiki,clip.file)||DriveFile.eager(options.wiki,clip.file))bring(false);
  optimized={destroy:function(){element.pause();element.removeAttribute('src');if(address)view.URL.revokeObjectURL(address);}};
 }
 if(!optimized&&clip.mediaType==='video'&&clip.mp4Id&&/^[A-Za-z0-9_-]{10,200}$/.test(String(clip.mp4Id))&&doc.defaultView&&doc.defaultView.google&&doc.defaultView.google.script){
  var Media=require('$:/plugins/huwiki/repertoire/drive-media.js'),Playback=require('$:/plugins/huwiki/abc/playback.js'),win=doc.defaultView||{};
  if(Media.available(win)){
   var stage=el('div','huwrep-media-single-stage'),button=el('button','huwrep-button','▶ Afspil video'),grant=el('button','huwrep-button','Giv adgang til MP4'),fallback=el('button','huwrep-button','Åbn Drev-afspilleren');
   button.type=grant.type=fallback.type='button';grant.hidden=true;wrapper.append(button,grant,fallback,stage);
   var player=null,url=null,selection=0,request=null,disposed=false;
   var owner={huwikiStop:stop};Playback.register(owner);
   function stop(){selection++;if(player){if(player.pause)player.pause();player.removeAttribute('src');player=null;}if(url){win.URL.revokeObjectURL(url);url=null;}stage.textContent='';button.textContent='▶ Afspil video';}
   function message(text){status.hidden=!text;status.textContent=text;}
   function prepare(){if(request)return request;if(Media.has(win,clip.mp4Id)){message('Video klar');return Promise.resolve(Media.get(win,clip.mp4Id));}
    message('Klargør video …');request=Media.fetchVideo(win,clip.mp4Id,clip.mp4ResourceKey).then(function(blob){if(!disposed){grant.hidden=true;message('Video klar');}return blob;},function(error){if(!disposed){grant.hidden=!error.grant;message(error.grant?'MP4-filen kræver adgang via Drev.':'Direkte video kunne ikke hentes. Brug Drev-afspilleren.');}throw error;}).finally(function(){request=null;});return request;
   }
   function play(){stop();Playback.start(owner);var run=selection;
    player=el('video','huwrep-media-single-video');player.playsInline=true;player.setAttribute('playsinline','');player.preload='auto';if(clip.aspect)player.style.aspectRatio=clip.aspect;stage.appendChild(player);button.textContent='■ Stop video';
    function start(blob){if(disposed||run!==selection||!player)return;var video=player;if(video.loop){video.pause();video.loop=false;video.style.opacity='';}video.controls=true;url=win.URL.createObjectURL(blob);video.src=url;video.addEventListener('play',function(){if(player===video)Playback.start(owner);});video.addEventListener('error',function(){if(player===video)message('Videoen kunne ikke afspilles. Brug Drev-afspilleren.');});var p=video.play();if(p&&p.catch)p.catch(function(){if(run===selection)message('Video klar · tryk på afspil');});}
    var ready=Media.get(win,clip.mp4Id);if(ready){start(ready);return;}
    player.loop=true;player.style.opacity='0';player.src=Media.primerSource;var p=player.play();if(p&&p.catch)p.catch(function(){});
    prepare().then(start,function(){if(run===selection)stop();});
   }
   button.addEventListener('click',function(){if(player)stop();else play();});
   grant.addEventListener('click',function(){grant.disabled=true;Media.pick(win,doc,[clip.mp4Id],'video/mp4','Vælg video').then(function(ids){if(ids.length&&!disposed)prepare().catch(function(){});}).catch(function(){message('Filvælgeren kunne ikke åbnes.');}).finally(function(){grant.disabled=false;});});
   fallback.addEventListener('click',function(){stop();Playback.start(owner);var frame=el('iframe','huwrep-recording-frame');frame.src=clip.src;frame.title=title;frame.setAttribute('allowfullscreen','');frame.setAttribute('allow','autoplay; fullscreen');stage.appendChild(frame);});
   prepare().catch(function(){});
   optimized={destroy:function(){disposed=true;stop();Playback.unregister(owner);}};
   openUrl=clip.openUrl||'https://drive.google.com/file/d/'+clip.id+'/view';
  }
 }
 if(!optimized&&clip.kind==='drive'&&/^[A-Za-z0-9_-]{10,200}$/.test(String(clip.id||''))){
  var base='https://drive.google.com/file/d/'+clip.id,resourceKey=String(clip.resourceKey||''),query=/^[A-Za-z0-9_-]{1,200}$/.test(resourceKey)?'?resourcekey='+resourceKey:'';
  media=el('iframe','huwrep-recording-frame');
  media.src=base+'/preview'+query;media.title=title+' · Optagelse';
  media.setAttribute('loading','eager');media.setAttribute('allow','autoplay; encrypted-media; fullscreen');
  if(clip.mediaType==='video'){media.setAttribute('allowfullscreen','');media.style.height='auto';media.style.aspectRatio='16 / 9';media.style.minHeight='200px';}
  media.setAttribute('referrerpolicy','strict-origin-when-cross-origin');
  openUrl=base+'/view'+query;
 }else if(!optimized&&clip.kind==='audio'){
  var src=audioSource(clip.src),local=audioSource(clip.localSrc),win=doc.defaultView||{};
  if(local&&!/^\.\//.test(local))local='';
  if(src||local){
   media=el(clip.mediaType==='video'?'video':'audio',clip.mediaType==='video'?'huwrep-media-single-video':'huwrep-recording-audio');media.controls=true;media.preload='none';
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
 else if(!optimized){status.textContent='Optagelsen kunne ikke åbnes.';status.hidden=false;}
 if(openUrl&&!/^(data|blob):/i.test(openUrl)){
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
  if(closed)return;closed=true;if(optimized)optimized.destroy();
  if(media&&clip.kind==='drive')media.src='about:blank';
  if(media&&clip.kind==='audio'){
   if(failed)media.removeEventListener('error',failed);
   if(media.pause)media.pause();media.removeAttribute('src');if(media.load)media.load();
  }
  wrapper.remove();
 }};
};
})();
