/*\
title: $:/plugins/huwiki/abc/embedded-pdf.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var PREFIX='data:application/pdf;base64,',MARKER='#huwiki-embedded-pdf=';
function clean(value){return String(value||'').replace(/\s+/g,'');}
function isReference(source){
 source=String(source||'');
 return source.indexOf(PREFIX)===0&&source.indexOf(MARKER,PREFIX.length)>=0;
}
function reference(wiki,title){
 var t=wiki&&wiki.getTiddler&&wiki.getTiddler(title),f=t&&t.fields||{};
 if(f.type!=='application/pdf'||f._canonical_uri||!String(f.text||'').trim())return '';
 // The fragment identifies the local asset without affecting fetch(data:).
 // Native Save PDF can therefore retain the original bytes unchanged.
 return PREFIX+clean(f.text)+MARKER+encodeURIComponent(title);
}
function decode(value,kind){
 var text=clean(value),binary;
 if(!text||text.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(text))throw Error('Den indlejrede '+kind+' er ikke gyldig base64.');
 try{binary=atob(text);}catch(error){throw Error('Den indlejrede '+kind+' kunne ikke læses.');}
 var bytes=new Uint8Array(binary.length);
 for(var i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 if(kind==='PDF'&&binary.slice(0,5)!=='%PDF-')throw Error('Den indlejrede fil er ikke en PDF.');
 if(kind==='JPEG'&&(bytes[0]!==255||bytes[1]!==216))throw Error('PDF-forhåndsvisningen er ikke et JPEG-billede.');
 return bytes;
}
function resolve(wiki,source){
 if(!isReference(source))return null;
 source=String(source);var at=source.indexOf(MARKER),title;
 try{title=decodeURIComponent(source.slice(at+MARKER.length));}catch(error){throw Error('PDF-referencen kunne ikke læses.');}
 var t=wiki&&wiki.getTiddler&&wiki.getTiddler(title),f=t&&t.fields||{};
 if(f.type!=='application/pdf'||!String(f.text||'').trim())throw Error('Den indlejrede PDF mangler: '+title);
 var data=clean(f.text);
 if(source.slice(0,at)!==PREFIX+data)throw Error('PDF-referencen er ændret. Åbn nummeret igen.');
 var titles=wiki.getTiddlerList?wiki.getTiddlerList(title,'repertoire-pdf-pages'):[];
 if(!titles||!titles.length)throw Error('Der mangler sidebilleder til PDF-filen: '+title);
 var pages=titles.map(function(pageTitle){
  var page=wiki.getTiddler(pageTitle),fields=page&&page.fields||{},width=Number(fields.width),height=Number(fields.height);
  if(fields.type!=='image/jpeg'||!String(fields.text||'').trim()||!Number.isInteger(width)||width<1||!Number.isInteger(height)||height<1)
   throw Error('PDF-sidebilledet mangler eller har ugyldige mål: '+pageTitle);
  return {title:pageTitle,base64:clean(fields.text),width:width,height:height};
 });
 return {title:title,base64:data,pages:pages};
}
function mount(host,options){
 options=options||{};
 var doc=host.ownerDocument,win=doc.defaultView,closed=false,ready=false,page=1,spread=Number(options.spread)===1?1:2,record=null,blobUrl='',timer=null;
 var frame=doc.createElement('div'),status=doc.createElement('p'),links=doc.createElement('div');
 frame.className='huwrep-book-pdf-frame huwrep-embedded-pdf';
 frame.setAttribute('role','group');frame.setAttribute('aria-label',options.title||'PDF-noder');
 status.className='huwrep-muted huwrep-book-pdf-status';status.setAttribute('role','status');
 links.className='huwrep-embedded-pdf-links';
 host.appendChild(frame);host.appendChild(status);host.appendChild(links);
 function notify(){if(!closed&&options.onState)options.onState(api.info());}
 function draw(){
  if(closed||!record)return;
  while(frame.firstChild)frame.removeChild(frame.firstChild);
  var shown=Math.min(spread,record.pages.length-page+1);
  frame.style.setProperty('--huwrep-pdf-columns',String(shown));
  for(var i=page-1;i<Math.min(record.pages.length,page-1+spread);i++){
   var item=record.pages[i],figure=doc.createElement('figure'),img=doc.createElement('img');
   figure.className='huwrep-embedded-pdf-page';figure.setAttribute('data-pdf-page',String(i+1));
   img.src='data:image/jpeg;base64,'+item.base64;img.alt=(options.title||record.title)+' · side '+(i+1);
   img.width=item.width;img.height=item.height;img.draggable=false;
   figure.appendChild(img);frame.appendChild(figure);
  }
  status.hidden=true;notify();
 }
 function go(index){
  if(closed||!ready)return false;
  page=Math.max(1,Math.min(record.pages.length,Math.floor(Number(index)||0)+1));draw();return true;
 }
 function turn(direction){
  if(closed||!ready)return false;
  if(direction>0&&page+spread>record.pages.length||direction<0&&page===1){
   if(options.onBoundary)options.onBoundary(direction);return false;
  }
  return go(Math.max(0,page-1+direction*spread));
 }
 var swipe=null;
 function pointerDown(event){
  swipe=event.pointerType==='touch'&&event.isPrimary?{id:event.pointerId,x:event.clientX,y:event.clientY}:null;
 }
 function pointerUp(event){
  var start=swipe;swipe=null;if(!start||start.id!==event.pointerId)return;
  var dx=event.clientX-start.x,dy=event.clientY-start.y;
  if(Math.abs(dx)>=65&&Math.abs(dy)<Math.abs(dx)*.65)turn(dx<0?1:-1);
 }
 function pointerCancel(){swipe=null;}
 frame.addEventListener('pointerdown',pointerDown,{passive:true});
 frame.addEventListener('pointerup',pointerUp,{passive:true});
 frame.addEventListener('pointercancel',pointerCancel,{passive:true});
 var api={element:frame,info:function(){return {page:page,count:record?record.pages.length:0,
   shown:record?Math.min(spread,record.pages.length-page+1):0,mode:spread===2?'spread':'single',ready:ready};},
  go:go,next:function(){return turn(1);},previous:function(){return turn(-1);},
  setFullscreen:function(active){frame.classList.toggle('huwrep-embedded-pdf-fullscreen',!!active);},
  setSpread:function(value){value=Number(value)===1?1:2;if(value===spread)return;spread=value;if(ready)draw();},
  destroy:function(){if(closed)return;closed=true;if(timer!==null)win.clearTimeout(timer);
   frame.removeEventListener('pointerdown',pointerDown);frame.removeEventListener('pointerup',pointerUp);frame.removeEventListener('pointercancel',pointerCancel);
   if(blobUrl)win.URL.revokeObjectURL(blobUrl);frame.remove();status.remove();links.remove();}
 };
 try{
  record=resolve(options.wiki,options.source);
  blobUrl=win.URL.createObjectURL(new win.Blob([decode(record.base64,'PDF')],{type:'application/pdf'}));
  var link=doc.createElement('a');link.href=blobUrl;link.textContent='Åbn original PDF';link.target='_blank';link.rel='noopener';link.className='huwrep-book-pdf-link';links.appendChild(link);
  var download=doc.createElement('a');download.href=blobUrl;download.download=record.title;download.textContent='Hent original PDF';download.className='huwrep-book-pdf-link';links.appendChild(download);
  ready=true;
  // Match the native asynchronous viewer: the book assigns _pdfPager before
  // it receives onState/onReady and starts its initial-page navigation.
  timer=win.setTimeout(function(){timer=null;if(closed)return;draw();if(options.onReady)options.onReady(api.info());},0);
 }catch(error){status.hidden=false;status.textContent=error.message||String(error);status.classList.add('huwrep-error');}
 return api;
}
function fit(width,height,targetWidth,targetHeight){
 var scale=Math.min(targetWidth/width,targetHeight/height);
 return {width:width*scale,height:height*scale,x:(targetWidth-width*scale)/2,y:(targetHeight-height*scale)/2};
}
async function printImage(item,doc){
 var bytes=decode(item.base64,'JPEG');
 if(Math.abs(item.width/item.height-210/297)<.002)return {data:bytes,width:item.width,height:item.height};
 // The existing Publisher puts raster pages on A4. Preserve a cropped
 // source page's proportions instead of stretching its notation.
 var img=doc.createElement('img');
 await new Promise(function(resolve,reject){img.onload=resolve;img.onerror=function(){reject(Error('PDF-sidebilledet kunne ikke åbnes: '+item.title));};img.src='data:image/jpeg;base64,'+item.base64;});
 var canvas=doc.createElement('canvas');canvas.width=1654;canvas.height=2339;
 var ctx=canvas.getContext('2d',{alpha:false}),box=fit(item.width,item.height,canvas.width,canvas.height);
 if(!ctx)throw Error('PDF-forhåndsvisningen kunne ikke tegnes.');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,box.x,box.y,box.width,box.height);
 var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/jpeg',.96);});
 if(!blob)throw Error('PDF-forhåndsvisningen kunne ikke dannes.');
 var result={data:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height};
 canvas.width=0;canvas.height=0;return result;
}
async function render(options){
 options=options||{};
 var record=resolve(options.wiki,options.source),images=[];
 if(options.countOnly)return {images:images,pages:record.pages.length};
 var doc=options.document||document;
 for(var i=0;i<record.pages.length;i++){
  images.push(await printImage(record.pages[i],doc));
  if(options.progress)options.progress('PDF '+(options.title||record.title)+' ('+(i+1)+' / '+record.pages.length+')');
 }
 return {images:images,pages:record.pages.length};
}
exports.isReference=isReference;exports.reference=reference;exports.resolve=resolve;
exports.decode=decode;exports.mount=mount;exports.render=render;exports.fit=fit;
})();
