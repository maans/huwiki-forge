/*\
title: $:/plugins/huwiki/abc/reader-controls.js
type: application/javascript
module-type: library
\*/
(function(){
'use strict';
var serial=0;
var specs={pages:[['1','Én side'],['2','To sider'],['3','Tre sider'],['4','Fire sider'],['stack','Sider under hinanden'],['flow','Rullende linje — vandret']],zoom:[['width','Tilpas bredde','Fit width'],['page','Hele siden','Fit page']].concat(
  [25,33,50,67,75,80,90,100,125,150,200].map(function(n){return [String(n),n+' %'];}))};
// Keep the tune's agreement and the transient controls on the same line.
// The reader retains the controls in its own focus, scroll and fullscreen scope.
function dockAgreement(host,toolbar){
 var score=host.closest('.huwrep-book-score'),book=score&&score.closest('.huwrep-book');
 var row=book&&Array.from(book.children).find(function(child){return child.classList.contains('huwrep-book-agreement');});
 if(!row)return function(){};
 var marker=host.ownerDocument.createComment('aftalebjælke');
 row.parentNode.insertBefore(marker,row);
 toolbar.insertBefore(row,toolbar.firstChild);
 toolbar.classList.add('huwabc-toolbar-docked');
 return function(){if(marker.parentNode)marker.replaceWith(row);};
}
function fitChoices(toolbar,quick,options){
 var labels=Array.from(quick.children).filter(function(child){return child.tagName==='LABEL';});
 var layout=toolbar.ownerDocument.createElement('div');
 layout.className='huwabc-layout-choices bb-tools';layout.hidden=true;
 options.insertBefore(layout,options.querySelector('summary').nextSibling);
 var slots=labels.map(function(label){var slot=toolbar.ownerDocument.createComment('layout');quick.insertBefore(slot,label);return slot;});
 var lastWidth=-1;
 function resize(){
  // Test the controls at their natural widths, including the current page range.
  var width=toolbar.clientWidth;if(width===lastWidth)return;lastWidth=width;
  toolbar.classList.toggle('huwabc-toolbar-small',width<440);
  toolbar.classList.remove('huwabc-toolbar-compact');
  if(!layout.hidden)labels.forEach(function(label,index){slots[index].after(label);});
  var compact=quick.scrollWidth>quick.clientWidth+1;
  if(compact)labels.forEach(function(label){layout.appendChild(label);});
  layout.hidden=!compact;toolbar.classList.toggle('huwabc-toolbar-compact',compact);
 }
 var win=toolbar.ownerDocument.defaultView,observer=win.ResizeObserver&&new win.ResizeObserver(resize);
 if(observer)observer.observe(toolbar);else win.addEventListener('resize',resize);
 // The reader may still be populating the play and page controls when mounted.
 var frame=win.requestAnimationFrame(function(){lastWidth=-1;resize();});
 resize();return function(){win.cancelAnimationFrame(frame);if(observer)observer.disconnect();else win.removeEventListener('resize',resize);};
}
function create(host){
 var d=host.ownerDocument;host.classList.add('huwabc-score-reader','huwabc-ensemble-reader');
 function el(tag,cls,text,parent){var n=d.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;if(parent)parent.appendChild(n);return n;}
 var style=el('style','','',host);style.textContent='\n.huwabc-ensemble-reader.bb-score{padding:0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit}.huwrep-book .huwabc-ensemble-print-score{display:none}.huwrep-book .huwabc-ensemble-desk .huwabc-ensemble-print-score{display:inline-flex}.huwabc-ensemble-toolbar{position:relative;z-index:4;margin:0}.huwabc-ensemble-controls{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;padding:4px 8px;min-height:42px;margin:0;box-sizing:border-box;transition:opacity .2s,transform .2s}.huwabc-ensemble-quick{display:flex;align-items:center;gap:6px;flex:1 1 auto!important;min-width:0;overflow-x:auto;scrollbar-width:thin}.huwabc-ensemble-quick>*{flex-shrink:0}.huwabc-ensemble-controls>*{flex-shrink:0}.huwabc-ensemble-controls label{font-size:0;gap:0;display:block}.huwabc-ensemble-controls select{max-width:180px}.huwabc-ensemble-controls .huwabc-ensemble-summary{display:none}.bb-controls-hidden{opacity:0!important;pointer-events:none!important;transform:translateY(-8px);background:transparent!important;box-shadow:none!important}.bb-reveal-controls{position:absolute;right:10px;top:4px;z-index:6;min-width:30px;opacity:.65}.bb-reveal-controls[hidden]{display:none!important}.huwabc-ensemble-reader{position:relative}.huwabc-ensemble-reader button,.huwabc-ensemble-reader select,.huwabc-ensemble-reader input{font-size:12px;padding:6px 9px;border-color:#d1ddd7;border-radius:6px}.huwabc-ensemble-controls button:first-child{background:#286d58;color:#fff}.huwabc-ensemble-summary{font-size:11px;color:#52706b;margin-left:auto}.huwabc-ensemble-options{position:absolute;top:100%;left:8px;right:8px;z-index:5;box-sizing:border-box;margin:0;padding:10px 12px;border:1px solid #bdcfc6;border-radius:0 0 8px 8px;background:#f4faf7;color:#173c3e;box-shadow:0 10px 24px #172d3230;max-height:min(70dvh,calc(100dvh - 110px));overflow:auto;overscroll-behavior:auto}.huwabc-ensemble-options:not([open]){display:none}.huwabc-ensemble-options>summary[hidden]{display:none}.huwabc-ensemble-options-button{white-space:nowrap}.huwabc-ensemble-options-button[aria-expanded=true]{background:#dceee4}.huwabc-ensemble-options-button::after{content: ""}.huwabc-ensemble-options>summary{font-size:12px;font-weight:600;cursor:pointer}.huwabc-ensemble-options .bb-tools{margin:10px 0;gap:9px}.huwabc-ensemble-options p,.huwabc-ensemble-options .bb-meta{font-size:12px}.huwabc-ensemble-reader .bb-picker{grid-template-columns:repeat(auto-fit,minmax(170px,1fr));font-size:12px}.huwabc-ensemble-reader .bb-picker label{font-size:12px}.huwabc-ensemble-reader .bb-notes{background:#fff;margin:0 12px;min-width:0}.huwabc-ensemble-pages[hidden]{display:none!important}.bb-horizontal{overflow-x:auto!important;scroll-behavior:auto!important;overscroll-behavior-x:contain}.bb-horizontal .bb-reader-page{max-width:none!important}.huwabc-ensemble-pages{display:flex;justify-content:center;align-items:center;gap:6px;margin:0}.huwabc-ensemble-pages label{font-size:0}.huwabc-ensemble-pages select{font-size:12px}.huwabc-ensemble-reader>.bb-meta{font-size:11px;margin:4px 14px}.huwabc-ensemble-reader .huwabc-ensemble-plan{display:none}.huwabc-ensemble-harmony{margin:8px 14px;font-size:12px}.huwabc-ensemble-reader .bb-editor{margin:10px 12px}.huwabc-ensemble-reader .bb-editor p{font-size:12px}.huwabc-ensemble-frame{padding:0!important}.huwabc-ensemble-reader.huwabc-ensemble-desk{position:fixed;inset:0;z-index:10000;box-sizing:border-box;width:100vw;max-width:none;height:100dvh;margin:0;padding:8px;background:white;overflow:auto;overscroll-behavior:contain}.huwabc-ensemble-desk .bb-notes{margin:0}.huwabc-ensemble-desk .bb-reveal-controls{position:fixed;top:8px;right:10px}.huwabc-ensemble-desk .huwabc-ensemble-toolbar{position:sticky;top:-8px;background:white;z-index:4}.huwabc-ensemble-desk .huwabc-ensemble-controls{padding:4px;box-shadow:0 1px 0 #dce5e2}.huwabc-ensemble-desk .huwabc-ensemble-pages{margin:0 0 0 auto}.huwabc-ensemble-desk .huwabc-ensemble-summary{display:none}.huwabc-ensemble-desk .huwabc-ensemble-options{left:0;right:0;margin:0}.huwabc-ensemble-desk .huwabc-mini-mixer{z-index:10100}@media print{.huwabc-ensemble-toolbar,.bb-reveal-controls,.huwabc-ensemble-controls,.huwabc-ensemble-options,.huwabc-ensemble-pages,.huwabc-ensemble-reader>.bb-meta,.huwabc-ensemble-harmony{display:none!important}.huwabc-ensemble-reader .bb-notes{margin:0;overflow:visible}}';
 style.textContent+='.huwabc-score-reader button,.huwabc-score-reader select,.huwabc-score-reader input{font:12px system-ui;padding:6px 9px;border:1px solid #d1ddd7;border-radius:6px;background:white;color:#173c3e}.huwabc-score-reader .huwabc-page-toolbar,.huwabc-score-reader .huwabc-page-nav,.huwabc-score-reader .huwabc-mini-open{display:none!important}.huwabc-score-reader .huwabc-ensemble-controls label{font-size:0}.huwabc-score-reader .huwabc-ensemble-options label{font-size:12px}.huwabc-score-reader .huwabc-ensemble-options input[type=checkbox]{width:auto}.huwabc-score-reader .huwabc-ensemble-options .bb-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:end}.huwabc-score-reader .huwabc-generic-notes{margin:0 12px}.huwabc-score-reader .huwabc-minimal-controls{display:flex;gap:6px;min-height:0;margin:0;padding:0}.huwabc-score-reader .huwabc-minimal-paper{padding:0}.huwabc-score-reader .huwabc-notation-status{display:none}.huwabc-score-reader [data-page-mode=flow] .huwabc-pages-track{display:flex!important;flex-direction:row;justify-content:flex-start;align-items:flex-start;width:max-content}.huwabc-score-reader [data-page-mode=flow] .huwabc-page{flex:none}.huwabc-score-reader .huwabc-ensemble-quick{overflow-x:auto}';
 style.textContent+=`
.huwabc-score-reader .huwabc-ensemble-toolbar{position:relative;height:0;z-index:4}
.huwabc-score-reader .huwabc-toolbar-docked{height:auto}
.huwabc-score-reader .huwabc-toolbar-docked .huwrep-book-agreement{box-sizing:border-box;align-items:center;padding-right:44px;min-height:34px}
.huwabc-score-reader .huwabc-ensemble-controls{position:absolute;inset:0 0 auto;align-items:center;box-sizing:border-box;min-height:34px;padding:2px 5px;background:#edf5ef;z-index:1}
.huwabc-score-reader .huwabc-toolbar-docked .huwabc-ensemble-controls{min-height:max(34px,100%)}
.huwabc-score-reader .huwabc-ensemble-toolbar .bb-reveal-controls{position:absolute;top:2px;right:4px;min-height:30px}
.huwabc-score-reader .huwabc-ensemble-toolbar .huwabc-ensemble-options{top:max(100%,var(--huwabc-controls-height,34px))}
.huwabc-score-reader .huwabc-ensemble-toolbar .huwabc-layout-choices{margin-top:0}
.huwabc-score-reader .huwabc-layout-choices[hidden],.huwabc-score-reader .huwabc-layout-choices label[hidden]{display:none!important}
.huwabc-score-reader .huwabc-layout-choices label{display:grid;gap:2px}
.huwabc-score-reader:not(.huwabc-ensemble-desk) .huwabc-desk-songs{display:none}
.huwabc-score-reader .huwabc-toolbar-small .abcjs-midi-start :is(.huwabc-minimal-label-play,.huwabc-minimal-label-pause){display:none!important}
.huwabc-score-reader .huwabc-toolbar-compact .huwabc-ensemble-controls{flex-wrap:nowrap}
.huwabc-score-reader .huwabc-toolbar-compact .huwabc-ensemble-quick{flex-wrap:wrap;overflow:visible;gap:3px}
.huwabc-score-reader .huwabc-toolbar-compact .huwabc-ensemble-pages{gap:2px;margin-left:auto}
.huwabc-score-reader .huwabc-toolbar-compact .huwabc-ensemble-pages select{min-width:0;max-width:9em}
.huwabc-score-reader .huwabc-toolbar-compact .huwabc-ensemble-pages button{font-size:0;min-width:30px;padding:4px}
.huwabc-toolbar-compact .huwabc-ensemble-pages button::before{content:"←";font:17px system-ui}
.huwabc-toolbar-compact .huwabc-ensemble-pages button:last-child::before{content:"→"}
.huwabc-score-reader.huwabc-ensemble-desk .huwabc-ensemble-toolbar{position:sticky;top:-8px;height:0}
.huwabc-score-reader.huwabc-ensemble-desk .huwrep-book-agreement{display:none}
@media screen{
/* Standalone scores have no agreement row to dock into. Reserve the toolbar's
   own height inside the score so overflow-clipping ancestors cannot crop it. */
.huwabc-score-reader .huwabc-ensemble-toolbar.music-click-controls{height:auto;min-height:34px}
.huwabc-score-reader .music-click-controls .huwabc-ensemble-controls{position:relative;inset:auto;min-height:34px;border-radius:7px}
.huwabc-score-reader .music-click-controls .bb-reveal-controls{right:4px;top:2px;opacity:1}
.huwabc-score-reader .music-click-controls .bb-controls-hidden{visibility:hidden;transition:none;transform:none}
.huwabc-score-reader .music-click-controls .huwabc-ensemble-options[open]{position:relative;inset:auto;max-width:100%;box-sizing:border-box}
}
@media print{.huwabc-score-reader .huwabc-toolbar-docked{position:static;display:block!important;height:auto}}
`;
 var toolbar=el('div','huwabc-ensemble-toolbar','',host),controls=el('div','huwabc-ensemble-controls huwabc-minimal-controls','',toolbar),options=el('details','huwabc-ensemble-options','',toolbar);
 var summary=el('summary','','Stemmer og øvning',options);summary.hidden=true;options.id='huwabc-reader-options-'+(++serial);options.setAttribute('role','region');options.setAttribute('aria-label','Stemmer og øvning');
 var optionsButton=el('button','huwabc-ensemble-options-button','⋯');optionsButton.type='button';optionsButton.title='Stemmer og øvning';optionsButton.setAttribute('aria-label','Stemmer og øvning');optionsButton.setAttribute('aria-controls',options.id);optionsButton.setAttribute('aria-expanded','false');
 var pageTools=el('div','huwabc-ensemble-pages'),quick=el('div','huwabc-ensemble-quick');
 function choice(label,items,parent){var wrap=el('label','',label,parent||controls),select=el('select','','',wrap);select.setAttribute('aria-label',label);items.forEach(function(item){var o=el('option','',item[1],select);o.value=item[0];});return select;}
 function button(label,parent,action){var n=el('button','',label,parent||controls);n.type='button';if(action)n.addEventListener('click',action);return n;}
 function finish(){Array.from(controls.children).forEach(function(n){if(n!==quick)quick.appendChild(n);});quick.appendChild(pageTools);controls.appendChild(quick);controls.appendChild(optionsButton);}
 return {toolbar:toolbar,controls:controls,options:options,optionsButton:optionsButton,pageTools:pageTools,quick:quick,choice:choice,button:button,finish:finish,specs:specs};
}
function bind(host,controls,options,optionsButton,bookNavigation){const d=host.ownerDocument;function el(tag,text){const n=d.createElement(tag);if(text)n.textContent=text;host.appendChild(n);return n;}
 const reveal=el('button','⋯');reveal.type='button';reveal.className='bb-reveal-controls';reveal.setAttribute('aria-label','Vis betjening');reveal.title='Vis betjening';reveal.hidden=true;controls.parentNode.appendChild(reveal);
 const toolbar=controls.parentNode,restoreAgreement=dockAgreement(host,toolbar);
 const explicit=!toolbar.classList.contains('huwabc-toolbar-docked')&&host.classList.contains('huwabc-score-reader');
 if(explicit){
  toolbar.classList.add('music-click-controls');
  reveal.title='Vis afspilning og nodeværktøjer';reveal.setAttribute('aria-label',reveal.title);
 }
 const stopFit=fitChoices(toolbar,controls.querySelector('.huwabc-ensemble-quick'),options);
 if(bookNavigation){
  var songs=d.createElement('div');songs.className='huwabc-desk-songs bb-tools';
  [-1,1].forEach(function(step){
   var title=bookNavigation.adjacent(step),label=step<0?'Forrige nummer':'Næste nummer';
   var button=d.createElement('button');button.type='button';button.textContent=label;button.disabled=!title;
   if(title)button.title=label+' · '+title;
   button.addEventListener('click',function(){bookNavigation.jump(step);});songs.appendChild(button);
  });
  if(songs.querySelector('button:enabled'))options.insertBefore(songs,options.querySelector('summary').nextSibling);
 }
 const Size=d.defaultView.ResizeObserver;
 function measure(){toolbar.style.setProperty('--huwabc-controls-height',controls.offsetHeight+'px');}
 const size=Size&&new Size(measure);if(size)size.observe(controls);measure();
 let timer=0,selecting=false,keyboard=false;
 function hide(){if(options.open||selecting||keyboard&&controls.contains(d.activeElement))return;controls.classList.add('bb-controls-hidden');controls.setAttribute('aria-hidden','true');controls.inert=true;reveal.hidden=false;}
 function show(){clearTimeout(timer);controls.classList.remove('bb-controls-hidden');controls.removeAttribute('aria-hidden');controls.inert=false;reveal.hidden=true;if(!explicit)timer=setTimeout(hide,3000);}
 function closeOptions(focus){options.open=false;optionsButton.setAttribute('aria-expanded','false');if(focus)optionsButton.focus({preventScroll:true});show();}
 optionsButton.onclick=()=>{options.open=!options.open;optionsButton.setAttribute('aria-expanded',String(options.open));show();};
 var dismiss=require('$:/plugins/huwiki/abc/popup-behavior.js').bind(host,{keepOpen:function(menu,target){return menu===options&&optionsButton.contains(target);},onClose:function(menu){if(menu===options)closeOptions(false);}});
 function escape(e){if(e.key==='Escape'&&options.open){e.preventDefault();e.stopImmediatePropagation();closeOptions(true);}}
 reveal.onclick=()=>{
 show();controls.querySelector('button')?.focus({preventScroll:true});};
 function nearTop(e){if(explicit)return;if(e.target===reveal||!host.contains(e.target))return;const r=toolbar.getBoundingClientRect();if(e.clientY>=r.top&&e.clientY<r.top+Math.max(r.height,48))show();}
 function key(e){if(!explicit&&e.key==='Tab'){keyboard=true;show();}}
 function pointer(e){keyboard=false;if(controls.contains(e.target)){selecting=e.target.tagName==='SELECT';show();}}
 function done(){if(controls.inert)return;selecting=false;show();}
 controls.addEventListener('change',done);controls.addEventListener('focusout',done);controls.addEventListener('focusin',show);
 options.addEventListener('focusin',show);options.addEventListener('change',show);
 d.addEventListener('keydown',escape,true);
 host.addEventListener('pointermove',nearTop);host.addEventListener('pointerdown',pointer);host.addEventListener('keydown',key);
 const observer=new MutationObserver(()=>{if(!explicit&&host.dataset.audioState==='playing')show();});observer.observe(host,{attributes:true,attributeFilter:['data-audio-state']});
 function dismissBar(e){
  if(!explicit||controls.inert||options.open)return;
  if(e.type==='keydown'&&e.key!=='Escape'||e.type==='pointerdown'&&toolbar.contains(e.target))return;
  keyboard=selecting=false;hide();
  if(e.type==='keydown')reveal.focus({preventScroll:true});
 }
 if(explicit){hide();d.addEventListener('pointerdown',dismissBar,true);d.addEventListener('keydown',dismissBar,true);}else show();
 return ()=>{d.removeEventListener('pointerdown',dismissBar,true);d.removeEventListener('keydown',dismissBar,true);clearTimeout(timer);observer.disconnect();if(size)size.disconnect();stopFit();restoreAgreement();controls.removeEventListener('change',done);controls.removeEventListener('focusout',done);controls.removeEventListener('focusin',show);options.removeEventListener('focusin',show);options.removeEventListener('change',show);dismiss();d.removeEventListener('keydown',escape,true);host.removeEventListener('pointermove',nearTop);host.removeEventListener('pointerdown',pointer);host.removeEventListener('keydown',key);reveal.remove();};
}
exports.create=create;exports.bind=bind;exports.specs=specs;
})();
