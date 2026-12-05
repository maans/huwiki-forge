/*\
title: $:/plugins/huwiki/abc/print-export.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
// Print is deliberately prepared INSIDE the current document: Quine/WKWebView
// may reject window.open('_blank') without surfacing a popup-blocked warning.
// A real PDF can also be generated locally from the notated SVG pages, without
// a network service, popup or dependency on window.print().
var current=null;
// On iPad/Quine, sending blob: URLs to the host opens the "No App found" dialog.
// File sharing works: generate first, then share during a separate user tap.
function isAppleTouch(){
 var ua=String(navigator.userAgent||'');
 return /iPad|iPhone|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&Number(navigator.maxTouchPoints)>1);
}
function el(d,tag,cls,text){var n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function text(da,en,language){return language==='da'?da:en;}
function notationLabel(label){
 var value=String(label||'').split(' · ').filter(function(part){return !/^(?:Noder|Notes|Klinger|Sounds):/.test(part)&&!/^Capo (?:fra|off)$/i.test(part)&&!/^Tab (?:fra|off)$/i.test(part);}).join(' · ').trim();
 // Keep ordinary pages free of default/off status. Active capo positions and
 // instrument-specific overrides are playing instructions and must print.
 return /^(?:C · (?:klingende noder|concert pitch)|C-partitur(?: · klingende)?|Skrevne stemmer|Written parts)$/.test(value)?'':value;
}
function addNotationLabel(page,label,geom){
 page.querySelectorAll('.huwabc-print-instrument').forEach(function(node){node.remove();});
 var value=notationLabel(label);if(!value)return null;
 var caption=el(page.ownerDocument,'div','huwabc-print-instrument',value);if(geom)caption.style.top=Math.max(.5,Math.min(3,geom.margin-3.5))+'mm';page.appendChild(caption);return caption;
}
function css(geom,additional){
 var w=geom.width,h=geom.height;
 return (additional||'')+'\n'+[
 '.huwabc-print-overlay{position:fixed!important;inset:0!important;z-index:2147483000!important;overflow:auto!important;background:#e6e8eb!important;color:#1c293c!important;overscroll-behavior:contain!important;}',
 '.huwabc-print-actions{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;padding:12px 16px;border-bottom:1px solid #c5cbd3;font:14px system-ui,sans-serif;}',
 '.huwabc-print-actions button,.huwabc-print-actions a{display:inline-flex;align-items:center;justify-content:center;border:1px solid #8594a7;border-radius:7px;background:#fff;color:#1c293c;padding:9px 12px;font:600 14px system-ui,sans-serif;text-decoration:none;cursor:pointer;}',
 '.huwabc-print-actions .huwabc-print-primary{background:#17477c;color:white;border-color:#17477c;}',
 '.huwabc-print-actions [hidden]{display:none!important}',
 '.huwabc-print-actions select{font:inherit;max-width:100%;padding:8px;border:1px solid #8594a7;border-radius:6px;background:white;color:#1c293c}.huwabc-print-scope{display:flex;align-items:center;gap:6px;max-width:100%;font-size:13px}.huwabc-print-more{position:relative}.huwabc-print-more>summary{cursor:pointer;padding:9px}.huwabc-print-more[open]{background:#f0f3f6;border-radius:6px}.huwabc-print-overlay .huwabc-page-body>img{display:block;width:100%;height:auto}.huwabc-print-overlay .huwabc-original-page{display:block;width:100%;height:100%;object-fit:contain}',
 '.huwabc-print-more>summary{list-style:none}.huwabc-print-more[open]{position:relative}.huwabc-print-menu{position:absolute;right:0;top:100%;z-index:5;display:flex;flex-direction:column;gap:8px;width:max-content;max-width:calc(100vw - 32px);padding:12px;background:white;border:1px solid #c5cbd3;border-radius:7px;box-shadow:0 6px 20px #0002;box-sizing:border-box}.huwabc-print-more:not([open])>.huwabc-print-menu{display:none}.huwabc-print-actions .huwabc-print-header{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.huwabc-print-status{width:100%;font-size:12px;line-height:1.4;color:#4b5563;}',
 '.huwabc-print-header{flex:1;min-width:130px;font-weight:700}',
 '.huwabc-print-pages{padding:12px 0 24px;}',
 '.huwabc-print-overlay .huwabc-page{display:block!important;position:relative!important;box-sizing:border-box!important;width:'+w+'mm!important;height:'+h+'mm!important;max-width:none!important;aspect-ratio:auto!important;padding:0!important;margin:8mm auto!important;background:white!important;box-shadow:0 3px 16px #7773;overflow:hidden!important;break-after:page;page-break-after:always;}',
 '.huwabc-print-overlay .huwabc-page:last-child{break-after:auto;page-break-after:auto;}',
 '.huwabc-print-overlay .huwabc-page-body{display:flow-root;}',
 '.huwabc-print-overlay .huwabc-system-block{line-height:0;break-inside:avoid;}',
 '.huwabc-print-overlay .huwabc-system-block svg{display:block;width:100%!important;height:auto!important;overflow:visible!important;}',
 '.huwabc-print-overlay .huwabc-page-folio{position:absolute;right:8mm;bottom:3mm;color:#777;font:9pt system-ui,sans-serif;}',
 '.huwabc-print-overlay .huwabc-print-instrument{position:absolute;top:3mm;right:8mm;z-index:1;font:8pt system-ui,sans-serif;color:#555;letter-spacing:.025em;white-space:nowrap;}',
 '@page{size:'+w+'mm '+h+'mm;margin:0}',
 '@media print{',
 ' body.huwabc-printing{background:#fff!important;margin:0!important;padding:0!important;}',
 ' body.huwabc-printing > :not(.huwabc-print-overlay){display:none!important;}',
 ' body.huwabc-printing .huwabc-print-overlay{position:static!important;inset:auto!important;overflow:visible!important;background:white!important;z-index:auto!important;}',
 ' body.huwabc-printing .huwabc-print-actions{display:none!important;}',
 ' body.huwabc-printing .huwabc-print-pages{padding:0!important;margin:0!important;}',
 ' body.huwabc-printing .huwabc-page{margin:0!important;box-shadow:none!important;}',
 '}'
 ].join('\n');
}
function base64Bytes(b64){var raw=atob(b64),out=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out;}
function pdfFromJpegs(images,geom){
 var enc=new TextEncoder(),chunks=[],position=0,offsets=[0],objects=3+3*images.length;
 function put(s){var x=typeof s==='string'?enc.encode(s):s;chunks.push(x);position+=x.byteLength;}
 function begin(id){offsets[id]=position;put(id+' 0 obj\n');}
 function end(){put('\nendobj\n');}
 put('%PDF-1.4\n%\x80\x81\x82\x83\n');
 begin(1);put('<< /Type /Catalog /Pages 2 0 R >>');end();
 begin(2);put('<< /Type /Pages /Kids ['+images.map(function(_,i){return (4+3*i)+' 0 R';}).join(' ') +'] /Count '+images.length+' >>');end();
 begin(3);put('<< /Producer (HUWiki ABC) /Creator (HUWiki Music Edition) >>');end();
 var ptW=+(geom.width*72/25.4).toFixed(4),ptH=+(geom.height*72/25.4).toFixed(4);
 images.forEach(function(img,i){
  var page=4+3*i,stream=page+1,jpg=page+2;
  begin(page);put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+ptW+' '+ptH+'] /Resources << /XObject << /Im0 '+jpg+' 0 R >> >> /Contents '+stream+' 0 R >>');end();
  var code='q '+ptW+' 0 0 '+ptH+' 0 0 cm /Im0 Do Q\n';
  begin(stream);put('<< /Length '+enc.encode(code).length+' >>\nstream\n'+code+'endstream');end();
  begin(jpg);put('<< /Type /XObject /Subtype /Image /Width '+img.width+' /Height '+img.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.bytes.byteLength+' >>\nstream\n');put(img.bytes);put('\nendstream');end();
 });
 var xref=position;put('xref\n0 '+(objects+1)+'\n0000000000 65535 f \n');
 for(var j=1;j<=objects;j++)put(String(offsets[j]).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+(objects+1)+' /Root 1 0 R /Info 3 0 R >>\nstartxref\n'+xref+'\n%%EOF');
 return new Blob(chunks,{type:'application/pdf'});
}
function toSvgImage(svg,doc,extraCss){
 return new Promise(function(resolve,reject){
  var x=svg.cloneNode(true);x.setAttribute('xmlns','http://www.w3.org/2000/svg');
  x.removeAttribute('width');x.removeAttribute('height');
  x.setAttribute('width',String(svg.viewBox.baseVal.width));x.setAttribute('height',String(svg.viewBox.baseVal.height));
  var s=doc.createElementNS('http://www.w3.org/2000/svg','style');
  s.textContent=(extraCss||'')+'\ntext,tspan{fill:#222}';x.insertBefore(s,x.firstChild);
  var markup=new XMLSerializer().serializeToString(x),url=URL.createObjectURL(new Blob([markup],{type:'image/svg+xml;charset=utf-8'}));
  var img=new Image(),done=false;
  function finish(error){if(done)return;done=true;URL.revokeObjectURL(url);if(error)reject(error);else resolve(img);}
  img.onload=function(){finish();};img.onerror=function(){finish(new Error('Kunne ikke omdanne node-SVG til PDF-billede.'));};
  img.src=url;
 });
}
async function renderImages(pages,geom,label,extraCss,pageOffset){
 // 150 DPI is enough for A4 scores while keeping memory and file sizes modest.
 var dpi=200,pxPerMm=dpi/25.4,width=Math.round(geom.width*pxPerMm),height=Math.round(geom.height*pxPerMm),images=[],caption=notationLabel(label);
 for(var i=0;i<pages.length;i++){
  var p=pages[i],canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  var ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Lærred til PDF er ikke tilgængeligt.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.textBaseline='alphabetic';
  var body=p.querySelector('.huwabc-page-body'),systems=Array.from(body.querySelectorAll('.huwabc-system-block svg'));
  var contentWidthPercent=parseFloat(body.style.width)||100*(geom.width-2*geom.margin)/geom.width;
  var bodyWidthPx=width*contentWidthPercent/100;
  var x=(width-bodyWidthPx)/2,y=geom.margin*pxPerMm;
  for(var k=0;k<systems.length;k++){
   var svg=systems[k],vb=svg.viewBox.baseVal;if(!vb||!vb.width)continue;
   var drawnHeight=bodyWidthPx*vb.height/vb.width;
   var image=await toSvgImage(svg,document,extraCss);ctx.drawImage(image,x,y,bodyWidthPx,drawnHeight);y+=drawnHeight;
  }
  if(caption){ctx.fillStyle='#555';ctx.font=Math.round(8*pxPerMm*.352778)+'px sans-serif';ctx.textAlign='right';ctx.fillText(caption,width-8*pxPerMm,Math.min(5.6,Math.max(3,geom.margin-1))*pxPerMm,(geom.width-16)*pxPerMm);}
  ctx.fillStyle='#777';ctx.font=Math.round(9*pxPerMm*.352778)+'px sans-serif';ctx.textAlign='right';ctx.fillText(String((Number(pageOffset)||0)+i+1),width-8*pxPerMm,height-4.7*pxPerMm);
  var jpg=canvas.toDataURL('image/jpeg',.89),bytes=base64Bytes(jpg.substring(jpg.indexOf(',')+1));
  images.push({bytes:bytes,width:width,height:height});
  canvas.width=0;canvas.height=0;
 }
 return images.map(function(im){return {data:im.bytes,width:im.width,height:im.height};});
}
async function makePdf(pages,geom,label,extraCss){
 var images=await renderImages(pages,geom,label,extraCss);
 return pdfFromJpegs(images.map(function(im){return {bytes:im.data,width:im.width,height:im.height};}),geom);
}
function makeFilename(s,label){
 var instrument=label&&label.indexOf('Skrevne stemmer')!==-1?'-skrevne-stemmer':label&&label.indexOf('B♭')!==-1?'-Bb-sopransax':label&&label.indexOf('E♭')!==-1?'-Eb-sopranino':'-C';
 return String(s||'HUWiki Nodeark').replace(/[\\/:*?"<>|]/g,'-').trim().slice(0,90)+instrument+'.pdf';
}
// A scope switch closes the previous preview before opening another renderer.
function contextControl(d,context,close){
 if(!context||!context.choices||context.choices.length<2)return null;
 var label=el(d,'label','huwabc-print-scope'),select=el(d,'select');select.setAttribute('aria-label','Indhold');
 context.choices.forEach(function(c){var o=el(d,'option','',c.label);o.value=c.value;select.appendChild(o);});select.value=context.value||'piece';label.appendChild(select);
 select.addEventListener('change',function(){var value=select.value;close();context.onChange(value);});return label;
}
function open(options){
 options=options||{};var d=options.doc||document,body=d.body,lang=options.language||'da',nav=(d.defaultView||window).navigator||navigator;
 if((!options.pages||!options.pages.length)&&!options.prepare)return false;
 if(current&&current.close)current.close();
 if(options.context&&options.context.beforeOpen)options.context.beforeOpen();
 var oldOverflow=body.style.overflow,oldFocus=d.activeElement;
 var overlay=el(d,'section','huwabc-print-overlay'),bar=el(d,'header','huwabc-print-actions');
 overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',text('Udskriftsvisning','Print preview',lang));
 var filename=options.filename||makeFilename(options.title,options.instrumentLabel);
 var heading=el(d,'div','huwabc-print-header',(options.title||text('Nodeark','Sheet music',lang))+(options.instrumentLabel?' · '+options.instrumentLabel:''));
 var closeButton=el(d,'button','',text('Luk','Close',lang));closeButton.type='button';closeButton.setAttribute('aria-label',text('Luk','Close',lang));closeButton.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
 var primary=el(d,'button','huwabc-print-primary');primary.type='button';primary.setAttribute('aria-label',text('Udskriv','Print',lang));primary.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"/><path d="M17 11h1"/></svg>';primary.disabled=true;
 var download=el(d,'a','',text('Gem PDF','Save PDF',lang));download.setAttribute('aria-label',text('Gem PDF','Save PDF',lang));download.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>';download.hidden=true;download.setAttribute('download',filename);
 var more=el(d,'details','huwabc-print-more'),moreTitle=el(d,'summary','',text('Flere muligheder','More options',lang));moreTitle.setAttribute('aria-label',text('Indstillinger','Settings',lang));moreTitle.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 10v4m7-4v4m7-4v4"/></svg>';more.appendChild(moreTitle);var moreBody=el(d,'div','huwabc-print-menu');more.appendChild(moreBody);more.hidden=true;
 var share=el(d,'button','',text('Del…','Share…',lang));share.type='button';moreBody.appendChild(share);share.hidden=true;
 var status=el(d,'div','huwabc-print-status',text('Forbereder sider …','Preparing pages …',lang));status.setAttribute('role','status');
 bar.appendChild(heading);var scope=contextControl(d,options.context,close);if(scope)bar.appendChild(scope);
 if(options.context&&options.context.onNoteScale){
  var sizeLabel=el(d,'label','huwabc-print-scope',text('Nodestørrelse','Notation size',lang)),sizeSelect=el(d,'select');sizeSelect.setAttribute('aria-label',text('Nodestørrelse','Notation size',lang));
  [60,70,75,80,85,90,95,100,110,125].forEach(function(n){var option=el(d,'option','',n+' %');option.value=String(n);sizeSelect.appendChild(option);});sizeSelect.value=String(options.context.noteScale||100);sizeLabel.appendChild(sizeSelect);moreBody.appendChild(sizeLabel);
  sizeSelect.addEventListener('change',function(){var value=Number(sizeSelect.value);close();options.context.onNoteScale(value);});
 }
 [primary,download,more,closeButton,status].forEach(function(n){bar.appendChild(n);});
 var list=el(d,'main','huwabc-print-pages');overlay.appendChild(bar);overlay.appendChild(list);
 var style=el(d,'style');d.head.appendChild(style);
 var url=null,file=null,finished=false,pages=[],cleanups=[],sharePrimary=false;
 function close(){if(finished)return;finished=true;body.classList.remove('huwabc-printing');body.style.overflow=oldOverflow;overlay.remove();style.remove();if(url)URL.revokeObjectURL(url);cleanups.forEach(function(f){f();});d.removeEventListener('keydown',esc,true);if(current&&current.close===close)current=null;try{if(oldFocus&&oldFocus.isConnected)oldFocus.focus({preventScroll:true});}catch(ignore){}}
 function esc(ev){if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();close();}}
 closeButton.addEventListener('click',close);d.addEventListener('keydown',esc,true);
 var dismissMenus=require('$:/plugins/huwiki/abc/popup-behavior.js').bind(overlay);cleanups.push(dismissMenus);
 function backdrop(event){if(event.target===overlay||event.target===list)close();}
 overlay.addEventListener('click',backdrop);

 function doShare(){if(!file||!nav.share)return;more.open=false;Promise.resolve(nav.share({files:[file],title:options.title||'HUWiki ABC'})).catch(function(e){if(e.name!=='AbortError')status.textContent=text('Deling mislykkedes: ','Sharing failed: ',lang)+e.message;});}
 primary.addEventListener('click',function(){if(sharePrimary){doShare();return;}try{(d.defaultView||window).print();}catch(e){status.textContent=text('Udskrivning er blokeret: ','Print blocked: ',lang)+e.message;}});share.addEventListener('click',doShare);
 async function prepare(){
  try{
   var prepared=options.prepare?await options.prepare():options;
   if(prepared.cleanup){if(finished){prepared.cleanup();return;}cleanups.push(prepared.cleanup);}
   if(finished)return;
   var geom=prepared.geom||options.geom;pages=prepared.pages||options.pages;
   if(!pages||!pages.length)throw Error(text('Ingen sider at udskrive.','No pages to print.',lang));
   style.textContent=css(geom,options.css);
   pages.forEach(function(p){p.hidden=false;list.appendChild(p);});
   status.textContent=text('Forbereder PDF …','Preparing PDF …',lang);
   var blob=prepared.blob||await makePdf(pages,geom,options.instrumentLabel,options.css);if(finished)return;
   file=new File([blob],filename,{type:'application/pdf'});
   var canShare=false;try{canShare=!!(nav.share&&(!nav.canShare||nav.canShare({files:[file]})));}catch(ignore){}
   sharePrimary=isAppleTouch()&&canShare;
   primary.setAttribute('aria-label',sharePrimary?text('Del…','Share…',lang):text('Udskriv','Print',lang));primary.innerHTML=sharePrimary?'': '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"/><path d="M17 11h1"/></svg>';if(sharePrimary)primary.textContent=text('Del…','Share…',lang);primary.disabled=false;
   share.hidden=!canShare||sharePrimary;more.hidden=!options.context?.onNoteScale&&share.hidden;
   if(!isAppleTouch()){url=URL.createObjectURL(blob);download.href=url;download.hidden=false;}
   status.textContent=pages.length+' '+text('sider','pages',lang)+(sharePrimary?text(' · Vælg Udskriv eller Gem i Arkiver i delingsarket.',' · Choose Print or Save to Files in the share sheet.',lang):'');
  }catch(e){if(!finished)status.textContent=text('Kunne ikke klargøre udskriften: ','Could not prepare printing: ',lang)+(e&&e.message||String(e));}
 }
 // Style the shell before asynchronous source loading, then replace page geometry.
 style.textContent=css(options.geom||{width:210,height:297},options.css);
 body.appendChild(overlay);body.classList.add('huwabc-printing');body.style.overflow='hidden';current={close:close};closeButton.focus({preventScroll:true});
 var view=d.defaultView||window;if(view.requestAnimationFrame)view.requestAnimationFrame(prepare);else view.setTimeout(prepare,0);
 return true;
}
exports.contextControl=contextControl;
exports.notationLabel=notationLabel;exports.addNotationLabel=addNotationLabel;
exports.open=open;exports.pdfFromJpegs=pdfFromJpegs;exports.makePdf=makePdf;exports.renderImages=renderImages;
})();

