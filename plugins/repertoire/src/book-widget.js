/*\
title: $:/plugins/huwiki/repertoire/book-widget.js
type: application/javascript
module-type: widget
\*/
(function(){
"use strict";
var Widget=require("$:/core/modules/widgets/widget.js").widget;
var setOrder={read:function(){return null;},isReorder:function(){return false;}};
try{var orderModule=require("$:/plugins/huwiki/repertoire/set-order.js");if(orderModule.read)setOrder=orderModule;}catch(ignore){}
var model=require("$:/plugins/huwiki/repertoire/model.js");
var Layout=require("$:/plugins/huwiki/repertoire/book-layout.js");
var Practice=require("$:/plugins/huwiki/repertoire/practice.js");
var Printing=require("$:/plugins/huwiki/repertoire/print.js");
var LiveScore=require("$:/plugins/huwiki/repertoire/live-score.js");
var Performance=require("$:/plugins/huwiki/repertoire/performance-surface.js");
var SongViews=require("$:/plugins/huwiki/abc/song-views.js");if(!SongViews.choices)SongViews={choices:function(){return [];}};
var SheetPrint=require("$:/plugins/huwiki/abc/sheet-print.js");
var plainSong=function(){return [];};
try{var plainModule=require("$:/plugins/huwiki/repertoire/plain-song.js");if(typeof plainModule.read==="function")plainSong=function(wiki,fields){return plainModule.read(wiki,fields)||[];};}catch(ignore){}
function showPlain(doc,stage,f,blocks){
 var wrap=doc.createElement('div');wrap.className='huw-plain';stage.after(wrap);
 wrap.style.cssText='width:100%;min-height:0;flex:1;overflow:auto;background:#e8eeeb';
 if(!blocks.length){wrap.textContent='Der er endnu ingen sangtekst til dette nummer.';return wrap}
 var frame=doc.createElement('iframe');frame.title='Sangtekst';frame.style.cssText='width:100%;height:78vh;display:block;border:0';wrap.appendChild(frame);
 var page=frame.contentDocument;
 function make(p,tag,text){var n=page.createElement(tag);if(text)n.textContent=text;p.appendChild(n);return n}
 make(page.head,'title',f.title);
 make(page.head,'style',`@page{size:A4;margin:13mm 15mm}*{box-sizing:border-box}body{margin:0;color:#171c1a;background:#e8eeeb;font:13pt/1.26 Arial,sans-serif;overflow-wrap:anywhere}article{width:180mm;margin:0 auto;background:white}header{border-bottom:1pt solid #346252;margin-bottom:4mm;padding-bottom:3mm;break-after:avoid}h1{font:bold 20pt Georgia;margin:0 0 1mm}small{font-size:10pt}section{break-inside:avoid;padding:0 0 3mm;white-space:pre-line}strong{font:bold .92em Arial;display:block;color:#204e42;margin-bottom:1mm;break-after:avoid}main{column-gap:9mm}@media screen{article{padding:5%;width:100%;max-width:210mm;font-size:clamp(16px,2.7vw,21px)!important}main{column-count:1!important}}@media print{body{background:white}}`);
 var article=make(page.body,'article'),header=make(article,'header');make(header,'h1',f.title);
 make(header,'small',[...new Set([f.lyricist,f.composer].filter(Boolean))].join(' · '));
 var main=make(article,'main');
 for(let b of blocks){let box=make(main,'section');if(b.label)make(box,'strong',b.label.replace(/^Omkvæd \d+$/i,'Omkvæd'));make(box,'span',b.lines.join('\n'))}
 var copy=article.cloneNode(true);copy.style.cssText='position:absolute;visibility:hidden;left:-5000px;width:179mm!important;max-width:none;padding:0!important';page.body.appendChild(copy);
 for(let [cols,pt] of [[1,14],[1,13],[1,12],[2,13],[2,12],[2,11],[2,10.5]]){
 copy.style.setProperty('font-size',pt+'pt','important');copy.lastChild.style.setProperty('column-count',cols,'important');
 article.style.fontSize=pt+'pt';main.style.columnCount=cols;
 if(copy.offsetHeight<995)break;
 }
 copy.remove();wrap.printText=function(){frame.contentWindow.print()};return wrap
}

function isSheet(s){return !!(s&&s.fields['repertoire-sheet-format']==='chords'&&/^(above|chords-above)$/.test(s.fields['abc-chord-lyrics']));}
function songPrint(book,context,id){
 var s=book._songSession,doc=book.document,player=book._songPlayer;
 var Print=require('$:/plugins/huwiki/abc/print-export.js'),assets=require('$:/plugins/huwiki/abc/projector-sources.js');
 var formats=s.choices.filter(function(v){return ['lyrics','chords','pdf'].includes(v.kind);});
 var selected=formats.find(function(v){return v.id===(id||s.view);})||formats[0];
 if(selected&&selected.kind==='pdf'){var driveUrl=assets.pdfSource(book.wiki,selected.source);if(driveUrl.startsWith('https://drive.google.com/file/d/')){doc.defaultView.open(driveUrl.replace('/preview','/view'),'_blank','noopener');return;}}
 var labels={lyrics:'Tekst med akkorder',chords:'Akkordskema med tekst',pdf:'Noder fra PDF'};
 var previous=context.onChange;
 context=Object.assign({},context,{choices:formats.map(function(v){return {value:'sheet:'+v.id,label:labels[v.kind]};}).concat(context.choices.filter(function(v){return v.value!=='piece';})),value:'sheet:'+selected.id,
  onChange:function(value){if(value.indexOf('sheet:')===0)songPrint(book,context._original,value.slice(6));else previous(value);},_original:context});
 var title=s.title;
 return Print.open({doc:doc,title:title,context:context,language:'da',filename:title+' – '+labels[selected.kind]+'.pdf',
 css:'@media screen{.huwabc-print-overlay .huwabc-print-actions{padding-top:52px}.huwabc-print-overlay .huwabc-page{max-width:96vw!important;height:auto!important;aspect-ratio:210/297!important}}',
 prepare:async function(){
  if(selected.kind==='pdf'){
   var names=assets.pageTitles(book.wiki,selected.source),data=assets.pdfSource(book.wiki,selected.source);
   if(!names.length||!data.startsWith('data:application/pdf;base64,'))throw Error('Original PDF mangler.');
   var pages=names.map(function(n){var p=el(doc,'section','huwabc-page'),img=el(doc,'img','huwabc-original-page');img.alt=title;img.src=assets.imageSource(book.wiki,n);p.appendChild(img);return p;});
   await Promise.all(pages.map(function(p){return p.firstChild.decode();}));
   var bytes=Uint8Array.from(atob(data.split(',')[1]),function(c){return c.charCodeAt(0);});
   return {pages:pages,geom:{width:210,height:297,margin:0},blob:new Blob([bytes],{type:'application/pdf'})};
  }
  if(!player)throw Error('Sangen indlæses stadig. Prøv igen om et øjeblik.');
  var a=player.getArrangement(),model=require('$:/plugins/huwiki/abc/chord-overview.js').describe(s.ABC,a.source,a.fields['abc-bars-per-line'],a.fields);
  if(!model.rows.length)throw Error('Ingen sanglinjer i denne visning.');
  return {pages:SheetPrint.pages(doc,title,model.rows,selected.kind),geom:SheetPrint.geometry};
 }});
}
function sheetReader(book){
 var host=book.host;
 if(!isSheet(book._songSession)||book._songSession.choices.some(function(v){return v.id===book._songSession.view&&(v.kind==='pdf'||v.kind==='grips');}))return null;
 return host.querySelector('.huwrep-book-song .huwabc-page-viewport');
}
function scrollPager(v){
 function step(){return Math.max(1,Math.floor(v.clientHeight*.88));}
 function info(){
  var max=Math.max(0,v.scrollHeight-v.clientHeight),count=1+Math.ceil(max/step());
  return {page:v.scrollTop>=max-1?count:Math.min(count,1+Math.round(v.scrollTop/step())),count:count,shown:1};
 }
 function go(n){v.scrollTop=Math.max(0,n*step());return true;}
 return {info:info,go:go,selectPage:go,next:function(){return go(info().page);},previous:function(){return go(info().page-2);}};
}

var TEMP="$:/temp/huwiki/repertoire/active-setlist";
var MODE="$:/temp/huwiki/repertoire/book-mode";
function el(doc,tag,cls,label){
 var n=doc.createElement(tag);
 if(cls)n.className=cls;
 if(label!==undefined)n.textContent=String(label);
 return n;
}
function btn(doc,label,onClick,css){
 var b=el(doc,"button","huwrep-button "+(css||""),label);
 b.type="button";b.addEventListener("click",onClick);return b;
}
// Anchor a popup to its button but clamp both axes to the visible book and
// visual viewport. The toolbar can wrap, so a right-aligned menu is not
// necessarily near the right edge of the screen.
function popupPlacement(anchor,host,viewport,preferred,align,contentHeight){
 var gap=6,left=Math.max(viewport.left,host.left)+gap,right=Math.min(viewport.right,host.right)-gap;
 var top=Math.max(viewport.top,host.top)+gap,bottom=Math.min(viewport.bottom,host.bottom)-gap;
 var width=Math.max(1,Math.min(preferred,right-left));
 var x=Math.max(left,Math.min(align==='right'?anchor.right-width:anchor.left,right-width));
 var above=Math.max(0,anchor.top-top-gap),below=Math.max(0,bottom-anchor.bottom-gap);
 var up=below<contentHeight&&above>below;
 return {left:x-anchor.left,width:width,up:up,maxHeight:Math.max(1,up?above:below)};
}
function bindBookPopup(menu,panel,host,preferred,align){
 function reposition(){
  if(!menu.open||!menu.isConnected)return;
  var w=host.ownerDocument.defaultView,v=w.visualViewport,r=menu.getBoundingClientRect(),h=host.getBoundingClientRect();
  var viewport=v?{left:v.offsetLeft,top:v.offsetTop,right:v.offsetLeft+v.width,bottom:v.offsetTop+v.height}:{left:0,top:0,right:w.innerWidth,bottom:w.innerHeight};
  var p=popupPlacement(r,h,viewport,preferred,align,panel.scrollHeight);
  panel.style.boxSizing='border-box';panel.style.width=p.width+'px';panel.style.maxWidth=p.width+'px';
  panel.style.left=p.left+'px';panel.style.right='auto';
  panel.style.top=p.up?'auto':'calc(100% + 6px)';panel.style.bottom=p.up?'calc(100% + 6px)':'auto';
  panel.style.maxHeight=p.maxHeight+'px';panel.style.overflowY='auto';panel.style.overscrollBehavior='contain';
 }
 menu.reposition=reposition;
 menu.addEventListener('toggle',reposition);
 return reposition;
}
function choice(doc,id,label){
 var o=el(doc,"option","",label);o.value=id;return o;
}
// Inspect the displayed notation, never the ABC used only for PDF playback.
function singlePartNotation(notation,fields){
 if(!notation||!notation.abc||!fields||fields['abc-ensemble-data'])return false;
 var source=String(fields['abc-source']||'').replace(/%[^\n]*/g,'');
 if(!source.trim())return false;
 var voices=new Set(),match,pattern=/(?:^V:\s*|\[V:\s*)([^\s\]]+)/gm;
 while((match=pattern.exec(source)))voices.add(match[1]);
 return voices.size<=1;
}
// Keep reading choices per ABC source for the open wiki, including when a
// set is left and reopened. Never write these choices to the shared score.
var sessionLayouts=new WeakMap();
function layouts(wiki){
 if(!sessionLayouts.has(wiki))sessionLayouts.set(wiki,new Map());
 return sessionLayouts.get(wiki);
}
function songModeFor(book,fields){
 return book._songViews&&book._songViews[fields.title]||(fields["repertoire-sheet-format"]==="chords"?"chords":"notes");
}
function mountScoreLayout(book,initial,selected){
 var doc=book.document,wiki=book.wiki,saved=layouts(wiki);
 var i18n=require('$:/plugins/huwiki/abc/i18n.js'),en=i18n.language&&i18n.language(wiki)==='en';
 var specs=require('$:/plugins/huwiki/abc/reader-controls.js').specs;
 var group=el(doc,'div','huwrep-score-layout'),current,pref;
 group.setAttribute('role','group');group.setAttribute('aria-label',en?'Score layout':'Nodelayout');
 function picker(css,label,options,english){
  var input=el(doc,'select','huwrep-input '+css);
  input.setAttribute('aria-label',label);input.title=label;
  options.forEach(function(pair,i){input.appendChild(choice(doc,String(pair[0]),en&&english?english[i]:pair[1]));});
  group.appendChild(input);
  return input;
 }
 var bars=picker('huwrep-bars-per-line',en?'Bars per line':'Takter pr. linje',
  [['0',en?'Auto · bars per line':'Auto · takter pr. linje']].concat(
   [2,3,4,6,8].map(function(n){return [n,n+(en?' per line':' pr. linje')];}),
   [['balanced',en?'Balanced':'Balanceret'],['source',en?'Source line breaks':'Kildens linjeskift']]));
 var limit=picker('huwrep-bars-per-page',en?'Bars per page':'Takter pr. side',
  [['auto',en?'Auto · bars per page':'Auto · takter pr. side']].concat(
   [4,6,7,8,12,16,24,28,32,33].map(function(n){return [n,n+(en?' per page':' pr. side')];})));
 var views=picker('huwrep-page-mode',en?'Page view':'Sidevisning',specs.pages,
  ['One page','Two pages','Three pages','Four pages','Stacked pages','Scrolling line — horizontal']);
 var zoom=picker('huwrep-page-zoom','Zoom',specs.zoom,specs.zoom.map(function(item){return item[2]||item[1];}));
 var modes={'1':'single','2':'spread','3':'three','4':'four',stack:'stack',flow:'flow'};
 book._toolbar.appendChild(group);
 // One line above the score in fullscreen: the choices move to the settings menu.
 function place(){
  var body=book.host.querySelector('.huwrep-session-settings-body');
  var tight=book.host.classList.contains('huwrep-book-fullscreen')&&book._toolbar.clientWidth<1370;
  var home=tight&&body||book._toolbar;
  if(group.parentNode!==home){if(home===body)body.insertBefore(group,body.firstChild);else home.appendChild(group);}
 }
 function painting(pager,automatic){
  if(group.hidden)return false;
  place();
  views.value=pref.view||(automatic==='spread'?'2':'1');
  var mode=modes[views.value];
  if(pager&&pager.setView&&pager.info().mode!==mode)pager.setView(mode);
  if(pager&&pager.setZoom&&pager.element&&pager.element.getAttribute('data-page-zoom')!==zoom.value)pager.setZoom(zoom.value);
  return true;
 }
 book._applyScoreDesk=painting;
 function project(layout){
  var player=book._songPlayer;
  if(!layout)return;
  if(player){
   var a=player.getArrangement();
   if(a.sourceTitle===current.title)player.setScoreView({source:a.source,fields:Object.assign({},a.fields,layout)});
  }else if(book._score&&book._score.setRepertoireLayout)book._score.setRepertoireLayout(layout);
 }
 function sync(view){
  var fields=view?SongViews.resolve(wiki,book._songSession?book._songSession.fields:initial,view).fields:initial;
  current=fields;
  // Form and verse presentations use separate pagers. Keep the PDF controls independent.
  group.hidden=!!(view&&(view.kind!=='notation'||/^(mapped-form|form-pages|strophic-form)$/.test(view.id)||
   fields['abc-condense-verses']==='yes'&&/^(leadsheet|verse-pages|verse-spread)$/.test(view.id)))||
   !singlePartNotation({abc:true},fields);
  book.host.classList.toggle('huwrep-score-desk',!group.hidden);
  if(group.hidden)return;
  pref=saved.get(fields.title)||{};
  var value=pref.bars||fields['abc-bars-per-line'];
  bars.value=value&&value!=='auto'?value:'0';
  if(!bars.value)bars.value='0';
  limit.value=pref.limit||'auto';limit.disabled=pref.view==='flow';
  zoom.value=pref.zoom||'width';
  project(pref.layout);
 }
 function change(event){
  if(group.hidden||!current)return;
  var wasFlow=pref.view==='flow',key=event.target;
  if(key===views)pref.view=views.value;
  var flow=pref.view==='flow';
  limit.disabled=flow;
  if(key===bars||key===limit||flow!==wasFlow){
   // A per-page limit needs a measured line width. Source/automatic wrapping
   // remains available and drops that explicit limit when selected again.
   if(key===bars&&!Number(bars.value))limit.value='auto';
   if(limit.value!=='auto'&&!Number(bars.value))bars.value='4';
   var n=flow?0:Number(limit.value)||0,initialLine=current['abc-bars-per-line']||'0';
   var original=!n&&!flow&&bars.value===initialLine;
   pref.bars=bars.value;pref.limit=limit.value;
   pref.layout={'abc-bars-per-line':bars.value,'abc-bars-per-page':String(n),
    'abc-lines-per-page':flow?'1':n?String(Math.ceil(n/Number(bars.value))):original?current['abc-lines-per-page']||'0':'0',
    'abc-print-fixed-page':n||flow?'yes':original?current['abc-print-fixed-page']||'no':'no',
    'abc-parts-new-line':!original&&Number(bars.value)?'no':current['abc-parts-new-line'],
    'abc-repertoire-count-bars':!original&&Number(bars.value)?'yes':'no',
    'abc-repertoire-flow':flow?'yes':'no'};
   project(pref.layout);
  }
  pref.zoom=zoom.value;
  saved.set(current.title,pref);
  book.updateMode();
 }
 [bars,limit,views,zoom].forEach(function(input){input.addEventListener('change',change);});
 sync(selected);
 return sync;
}
var printerIcon='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3V9h18v9M18 18v3H6v-7h12z"/><path d="M17 11h1"/></svg>';

function notationSignature(views){return JSON.stringify(views.map(function(v){return [v.role,v.label,v.sourceTitle,v.pdf,v.video||null,v.recording||null];}));}
function materialLabel(wiki,view,views){
 if(view.recording&&view.recording.mediaType==='video')return view.label;
 function group(v){
  if(v.role==='recording')return 'Optagelse';
  if(v.role==='youtube')return 'YouTube';
  var source=wiki.getTiddler(v.sourceTitle),fields=source&&source.fields||{};
  return v.role==='chord-stabs'||v.abc&&fields['repertoire-sheet-format']==='chords'?'Akkorder':'Noder';
 }
 var label=group(view);
 if(views.filter(function(v){return group(v)===label;}).length>1){
  var detail={leadsheet:'leadsheet',guitar:'guitar',score:'partitur (PDF)',abc:view.label==='Partitur (ABC)'?'partitur (ABC)':'ABC',pdf:'PDF','chord-stabs':'guitar'}[view.role];
  if(detail)label+=' · '+detail;
 }
 return label;
}
function printDisplayedScore(book,context){
 if(book._score&&book._score.openPrintPreview&&book._score.openPrintPreview(context))return;
 if(book._win&&book._win.alert)book._win.alert('Noderne er ikke klar til udskrift endnu. Prøv igen, når noderne er indlæst.');
}
function icon(doc,label,glyph,action,css){
 var b=btn(doc,glyph,action,css);b.title=label;b.setAttribute("aria-label",label);return b;
}
function name(wiki,item){
 var t=wiki.getTiddler(item);return t?t.fields["music-title"]||item:item;
}
function shortName(wiki,item){
 var original=name(wiki,item),post=wiki.getTiddler(item);
 var orchestra=post&&wiki.getTiddler(post.fields["orchestra-title"]),label=orchestra&&(orchestra.fields.name||orchestra.fields.title)||"";
 var prefix=label+" · ";
 return label&&original.indexOf(prefix)===0?original.slice(prefix.length):original;
}
function prefersFrameSeparatedEdit(win){
 var nav=win&&win.navigator,ua=String(nav&&nav.userAgent||"");
 // iPadOS can advertise itself as a desktop Mac even in Chrome on iPad.
 return /iPad|iPhone|iPod/i.test(ua)||(/Macintosh/.test(ua)&&Number(nav&&nav.maxTouchPoints)>1);
}
function Book(parseTreeNode,options){this.initialise(parseTreeNode,options);}
Book.prototype=new Widget();
Book.prototype.disposeScore=function(){
 if(this._dismissPopups){this._dismissPopups();this._dismissPopups=null;}
 this._mixerToken=(this._mixerToken||0)+1;
 if(this._sheetObserver){this._sheetObserver.disconnect();this._sheetObserver=null;}
 if(this.host)this.host.classList.remove('sanghu-reader','huwrep-score-desk');
 this._songSession=null;this._songPlayer=null;this._syncScoreLayout=null;this._applyScoreDesk=null;
 if(this._notationControls){this._notationControls.destroy();this._notationControls=null;}
 if(this._videoMixer){this._videoMixer.destroy();this._videoMixer=null;}
 if(this._video){this._video.destroy();this._video=null;}
 if(this._recording){this._recording.destroy();this._recording=null;}
 if(this._pdfPager){this._pdfPager.destroy();this._pdfPager=null;}
 this._practiceBaseline=null;this._practiceAppliedKey=null;
 this._practiceWasEnabled=false;
 this._practiceScoreHost=null;this._practiceControls=null;
 if(this._observer){this._observer.disconnect();this._observer=null;}
 if(this._soundObserver){this._soundObserver.disconnect();this._soundObserver=null;}
 if(this._score){
  // Keep the immersive ABC reading state when a page turn changes melody.
  if(this._score._reader)this._readerCarry=this._score._reader.snapshot();
  try{this._score.onDestroy();}catch(_ignored){}
  this._score=null;
 }
 this.children=[];
};
Book.prototype.onDestroy=function(){
 if(this._editRaf&&this._win&&this._win.cancelAnimationFrame)this._win.cancelAnimationFrame(this._editRaf);
 this._editRaf=null;
 if(this._editCheck&&this._win)this._win.clearTimeout(this._editCheck);
 this._editCheck=null;this._editReturn=null;this._returnPage=null;
 this.disposeScore();
 if(this._fullscreen){this._fullscreen.destroy();this._fullscreen=null;}
 if(this.host&&this._boundKeys)this.host.removeEventListener("keydown",this._boundKeys);if(this.host&&this._sheetKey)this.host.removeEventListener("keydown",this._sheetKey,true);
 if(this.host&&this._readerBoundary)this.host.removeEventListener("huwabc-reader-boundary",this._readerBoundary);
 if(this.host&&this._swipeStart)this.host.removeEventListener("pointerdown",this._swipeStart);
 if(this.host&&this._swipeEnd)this.host.removeEventListener("pointerup",this._swipeEnd);
 this._boundKeys=null;this._readerBoundary=null;
 if(this._win&&this._resize)this._win.removeEventListener("resize",this._resize);
 if(this._win&&this._orientation)this._win.removeEventListener("orientationchange",this._orientation);
 this._win=null;this._resize=null;this._orientation=null;
 if(this.host)this.host.classList.remove("huwrep-book-fullscreen");
};
Book.prototype.render=function(parent,nextSibling){
 this.parentDomNode=parent;this.computeAttributes();
 var doc=this.document;
 var host=this.host=el(doc,"section","huwrep-book huwrep-session");
 parent.insertBefore(host,nextSibling);this.domNodes.push(host);
 host.tabIndex=-1;
 var startFullscreen=this.getAttribute("fullscreen","no")==="yes";
 if(doc.isTiddlyWikiFakeDom){
  host.appendChild(el(doc,"p","","Nodebogen er interaktiv. Åbn wikien i browseren for at bruge den."));
  return;
 }
 this._win=doc.defaultView;
 this.addEventListener("tm-edit-tiddler","handleEditTiddler");
 this.preference=this.wiki.getTiddlerText(MODE)||this.wiki.getTiddlerText("$:/config/maans/repertoire/default-page-mode","spread");
 if(["auto","single","spread"].indexOf(this.preference)<0)this.preference="auto";
 this.setlistTitle=this.getAttribute("setlist","")||this.wiki.getTiddlerText(TEMP)||"";
 this.pieceTitle=this.getAttribute("piece","");this.singleRole=this.getAttribute("role","");
 this.activeItem="";this._notationChoice=Object.create(null);
 this.applyPlaylistSelection();this._songViews=Object.create(null);
 this.practiceEnabled=false;this.practiceMetronome=false;
 this.practiceMuteByItem=Object.create(null);this.practiceOpen=false;
 this._resize=this.updateMode.bind(this);
 this._orientation=this.updateMode.bind(this);
 this._boundKeys=this._onKeyDown.bind(this);
 host.addEventListener("keydown",this._boundKeys); this._sheetKey=function(e){if(sheetReader(self)&&/^(ArrowLeft|ArrowRight|PageDown|PageUp|Home|End|Escape)$/.test(e.key))self._onKeyDown(e);};host.addEventListener("keydown",this._sheetKey,true);
 this._swipeStart=this.onSwipeStart.bind(this);this._swipeEnd=this.onSwipeEnd.bind(this);
 host.addEventListener("pointerdown",this._swipeStart,{passive:true});host.addEventListener("pointerup",this._swipeEnd,{passive:true});
 var self=this;
 this._fullscreen=require("$:/plugins/huwiki/abc/fullscreen.js").mount({host:host,onExit:function(){self.setFullscreen(false);}});
 this._readerBoundary=function(event){
  if(!event||!event.detail)return;
  var delta=Number(event.detail.direction);
  if(delta!==1&&delta!==-1)return;
  event.stopPropagation();
  self.changeSong(delta,delta<0);
 };
 host.addEventListener("huwabc-reader-boundary",this._readerBoundary);
 if(this._win){
  this._win.addEventListener("resize",this._resize);
  this._win.addEventListener("orientationchange",this._orientation);
 }
 this.draw();
 if(startFullscreen)this.setFullscreen(true);
 else if(!this.pieceTitle&&this._score&&this._win&&this._win.requestAnimationFrame){
  var initialScore=this._score;
  this._win.requestAnimationFrame(function(){
   if(self.host===host&&host.isConnected&&self._score===initialScore&&initialScore.openMiniMixer&&!host.classList.contains('huwrep-book-fullscreen')){
    if(!self.syncPlaylistMixer())initialScore.openMiniMixer(self._toolbar);
   }
  });
 }
};
Book.prototype.handleEditTiddler=function(event){
 var title=event.param||event.tiddlerTitle,score=this._score;
 // A second click from the old menu must not open another draft while the
 // first request is being handed to TiddlyWiki's normal navigator.
 if(this._editReturn&&this._editReturn.source===title)return false;
 if(!score||score.title!==title)return true;
 var pager=this.pager(),story=this.getVariable("tv-story-list")||"$:/StoryList";
 var reader=score._reader?score._reader.snapshot():this._readerCarry;
 if(reader)reader=Object.assign({},reader,{controlsOpen:false});
 var state={source:title,item:this.activeItem,setlist:this.setlistTitle,
  reader:reader,
  anchor:pager&&pager.anchor?pager.anchor():null,
  fullscreen:this.host.classList.contains("huwrep-book-fullscreen"),
  story:story,sourceWasOpen:this.wiki.getTiddlerList(story).indexOf(title)>=0,
  draft:null};
 this._editReturn=state;
 // Release the old SVG, audio and observers before the draft editor renders.
 // Merely leaving ABC's reader otherwise leaves the fullscreen book on top.
 this.disposeScore();
 this.setFullscreen(false);
 this.host.classList.remove("huwrep-reader-active","huwrep-reader-practice");
 this.host.hidden=true;this.host.textContent="";
 // On physical iPads a draft rendered in the SAME frame as the old animated
 // score can exhaust WebKit's tab memory. Let the old SVG/audio layers be
 // painted away over two frames before the native navigator creates a draft.
 // The original edit event is forwarded once, from our parent (bypassing this
 // book's own handler), without creating another editor or changing the source.
 if(prefersFrameSeparatedEdit(this._win)&&this._win.requestAnimationFrame&&this.parentWidget){
  var self=this,win=this._win,parent=this.parentWidget;
  state.pendingNavigation=true;
  this._editRaf=win.requestAnimationFrame(function(){
   self._editRaf=win.requestAnimationFrame(function(){
    self._editRaf=null;
    if(self._editReturn!==state||!self.host||!self.host.isConnected)return;
    state.pendingNavigation=false;
    parent.dispatchEvent(event);
    self.queueEditorCheck();
   });
  });
  return false;
 }
 this.queueEditorCheck();
 return true; // Desktop handoff stays native and synchronous.
};
Book.prototype.queueEditorCheck=function(){
 if(!this._editReturn||this._editCheck||!this._win)return;
 var self=this;
 // The navigator creates/reuses the draft synchronously after our handler.
 // Inspect on the next turn, never between edit-focus and draft creation.
 this._editCheck=this._win.setTimeout(function(){
  self._editCheck=null;self.checkEditorReturn();
 },0);
};
Book.prototype.checkEditorReturn=function(){
 var state=this._editReturn;
 if(!state||state.pendingNavigation||!this.host||!this.host.isConnected)return;
 var draft=this.wiki.findDraft(state.source),story=this.wiki.getTiddlerList(state.story);
 if(draft&&story.indexOf(draft)>=0){state.draft=draft;return;}
 // Save/cancel replace the draft with the original in the story. If the song
 // was opened just for this edit, the book remains its one reader on return.
 if(!state.sourceWasOpen&&story.indexOf(state.source)>=0){
  this.wiki.addTiddler(new $tw.Tiddler(this.wiki.getTiddler(state.story),{
   title:state.story,list:story.filter(function(title){return title!==state.source;})
  }));
  // A StoryList write schedules TiddlyWiki's DOM refresh. Let it dispose the
  // temporary standalone reader before mounting the embedded score again.
  state.returning=true;this.queueEditorCheck();return;
 }
 this._editReturn=null;
 this.activeItem=state.item;this.setlistTitle=state.setlist;
 this._readerCarry=state.reader;this._returnPage=state.anchor;
 this.host.hidden=false;
 this.draw();
 this.setFullscreen(state.fullscreen);
};
Book.prototype.applyPlaylistSelection=function(){
 if(this.pieceTitle||this.getVariable("currentTiddler")!=="Repertoire – Nodebog")return false;
 var choice=this.wiki.getTiddlerData("$:/temp/sangteam/playlist-item",null)||this.wiki.getTiddlerData("$:/temp/huwiki/repertoire/playlist-item",{}),set=this.wiki.getTiddlerText(TEMP);
 if(!set||choice.set!==set||model.entries(this.wiki,set).indexOf(choice.item)<0)return false;
 this.setlistTitle=set;this.activeItem=choice.item;this._youtubeView=false;return true;
};
Book.prototype.navigate=function(title){
 this.dispatchEvent({type:"tm-navigate",navigateTo:title,
  navigateFromTitle:this.getVariable("currentTiddler"),navigateFromNode:this,
  navigateSuppressNavigation:false});
};
Book.prototype.leave=function(title){
 this.setFullscreen(false);
 var story=this.getVariable("storyTiddler")||this.getVariable("currentTiddler");
 this.navigate(title);
 if(story&&story!==title)this.dispatchEvent({type:"tm-close-tiddler",param:story});
};
Book.prototype.selectSetlist=function(title){
 this.setlistTitle=title;this.activeItem="";this._youtubeView=false;
 this._enterDesk=false;this._firstPage=false;this.lastPage=false;
 this.wiki.addTiddler(new $tw.Tiddler({title:TEMP,type:"text/plain",text:title}));
 this.draw();
};
Book.prototype.changeFolderView=function(role){
 this._youtubeView=!this.pieceTitle&&role==="youtube";
 if(this.pieceTitle)this.singleRole=role;else model.setReadingPresentation(this.wiki,this.setlistTitle,null,role);
 if(this.applySongPresentation())return;
 this.draw();
};
Book.prototype.changeItemView=function(role){
 this._youtubeView=!this.pieceTitle&&role==="youtube";
 if(this.pieceTitle)this.singleRole=role;
 else if(!this._youtubeView)model.setReadingPresentation(this.wiki,this.setlistTitle,this.activeItem,role);
 if(this.applySongPresentation())return;
 this.draw();
};
function songChoice(choices,notation){
 if(!notation||notation.format==="youtube"||notation.format==="recording")return null;
 var exact=choices.find(function(choice){return choice.id===notation.songView||choice.id===notation.role;});
 if(exact)return exact;
 if(notation.format==="pdf")return choices.find(function(choice){return choice.kind==="pdf";})||null;
 return choices.find(function(choice){return choice.kind===(notation.role==="chord-stabs"?"chords":"notation");})||
  choices.find(function(choice){return choice.kind!=="pdf";})||null;
}
Book.prototype.applySongPresentation=function(){
 var session=this._songSession;if(!session||this._youtubeView)return false;
 var views=model.availableViews(this.wiki,session.title),notation=this.pieceTitle?
  views.find(function(view){return view.role===this.singleRole;},this)||views[0]:model.presentation(this.wiki,this.setlistTitle,this.activeItem);
 var selected=songChoice(session.choices,notation);if(!selected)return false;
 session.view=selected.id;this._selectedNotation=notation;
 if(this._songPlayer&&!this._songPlayer.setSongView(selected.id))return false;
 if(this._syncScoreLayout)this._syncScoreLayout(selected);
 this.updateNavigation();
 this.updateSongAgreement(notation);
 var select=this.host.querySelector('.huwrep-book-source');
 if(select&&select.value!=='plain-text'){var set=this.wiki.getTiddler(this.setlistTitle),overrides={};try{overrides=JSON.parse(set&&set.fields['repertoire-overrides']||'{}');}catch(ignore){}
  var prefs=model.readingPreferences(this.wiki,this.setlistTitle);
  select.value=this.pieceTitle?notation.role:Object.prototype.hasOwnProperty.call(prefs.items,this.activeItem)?prefs.items[this.activeItem]:overrides[this.activeItem]&&overrides[this.activeItem].sourceRole||'';}
 var caption=this.host.querySelector('.huwrep-book-source-caption');if(caption)caption.textContent='Visning: '+notation.label;
 // A presentation choice writes only the selected source role. Its own wiki
 // refresh must not tear down the ABC controller which is already playing.
 var saved=this.wiki.getTiddler(this.setlistTitle);if(saved)this._notationSavedSet=JSON.stringify(saved.fields);
 this.updateMode();return true;
};
Book.prototype.updateSongAgreement=function(notation){
 var row=this.host&&this.host.querySelector('.huwrep-book-agreement');if(!row)return;
 var agreement=model.effective(this.wiki,this.setlistTitle,this.activeItem,notation),record=this.wiki.getTiddler(notation&&notation.abcSourceTitle||name(this.wiki,this.activeItem)),fields=record&&record.fields||{};
 var values={key:agreement.key?(Number(fields['repertoire-capo'])>0?'Greb: ':'Toneart: ')+agreement.key:'',tempo:agreement.tempo?'Tempo: '+agreement.tempo:''};
 Object.keys(values).forEach(function(key){
  var node=row.querySelector('.huwrep-book-agreement-'+key);
  if(!node&&values[key]){node=el(this.document,'span','huwrep-book-agreement-'+key);row.insertBefore(node,row.firstChild);}
  if(node){node.textContent=values[key];node.hidden=!values[key];}
 },this);
 if(this._songSession)this._songSession.agreement=agreement;
};
// Outside a set the title selector lists canonical repertoire works, not
// alternate scores, embedded assets, or archived practice arrangements.
Book.prototype.titleChoices=function(setItems){
 if(!this.pieceTitle)return setItems.slice();
 var wiki=this.wiki,seen=new Set(),titles=[];
 function add(title){
  var t=title&&wiki.getTiddler(title);
  if(!t||seen.has(title)||title.indexOf("$:/")===0||t.fields["repertoire-work-title"]||/^(orchestra|orchestra-item|setlist)$/.test(t.fields["repertoire-kind"]||""))return;
  seen.add(title);titles.push(title);
 }
 model.orchestras(wiki).forEach(function(orchestra){
  model.items(wiki,orchestra.fields.title).forEach(function(item){add(item.fields["music-title"]);});
 });
 if(wiki.getTiddlersWithTag)wiki.getTiddlersWithTag("RepertoireMelodi").forEach(add);
 add(this.pieceTitle);
 return titles.sort(function(a,b){return shortName(wiki,a).localeCompare(shortName(wiki,b),"da",{sensitivity:"base"});});
};
Book.prototype.selectTitleChoice=function(title){
 if(title===this.activeItem)return;
 if(this.pieceTitle){
  // Open the target's actual tiddler, so its title, notes, player and source
  // views remain consistent. Do not mount another song in the old tiddler.
  this.leave(title);
 }else this.selectItem(title,false);
};
Book.prototype.selectItem=function(title,last){
 var pages=this._score&&(this._score._readingPages||this._score._pager);
 this._enterDesk=!!(pages&&pages.isDesk&&pages.isDesk());
 var scrollToTitle=!this._enterDesk&&this.host&&this.host.getBoundingClientRect&&this.host.getBoundingClientRect().top<0;
 this.activeItem=title;this.lastPage=!!last;this._firstPage=!last;this._returnPage=null;
 this.draw();
 if(scrollToTitle&&this.host.scrollIntoView)this.host.scrollIntoView({block:"start"});
};
Book.prototype.adjacentItem=function(delta){
 if(this.pieceTitle||(delta!==-1&&delta!==1))return null;
 var items=this._entries||model.entries(this.wiki,this.setlistTitle),index=items.indexOf(this.activeItem);
 return index>=0?items[index+delta]||null:null;
};
Book.prototype.changeSong=function(delta,last){
 var title=this.adjacentItem(delta);
 if(!title)return false;
 this.selectItem(title,!!last);
 if(this.document&&this.document.activeElement===this.document.body&&this.host&&this.host.focus)
  this.host.focus({preventScroll:true});
 return true;
};
Book.prototype.connectReadingPages=function(score){
 var book=this;
 score._bookNavigation={
  adjacent:function(delta){var item=book.adjacentItem(delta);return item?shortName(book.wiki,item):null;},
  change:function(delta){
   var pager=book.pager();
   return book._score===score&&!!(pager&&pager.info().count)&&book.changeSong(delta,delta<0);
  },
  jump:function(delta){return book.changeSong(delta,false);},
  ready:function(){if(book._score===score){book.applyEntry(book.pager());book.restoreReturnPage(book.pager());}}
 };
};
Book.prototype.applyEntry=function(pager){
 if(!pager)return;
 var pages=this._score&&(this._score._readingPages||this._score._pager);
 if(this._enterDesk&&(this._pdfPager||pages&&pages.setDesk)){
  this._enterDesk=false;
  if(this._pdfPager)this.setFullscreen(true,false);else pages.setDesk(true);
 }
 if(!this.lastPage&&!this._firstPage)return;
 var info=pager.info();
 if(!info.count)return;
 var spread=this._pdfPager&&info.mode==="spread"?2:info.shown||1;
 var target=this.lastPage?Math.floor((info.count-1)/spread)*spread:0;
 this.lastPage=false;this._firstPage=false;
 if(info.page!==target+1)pager.go(target,false);
};
// Returning from the editor remounts the score. Ensemble and song readers
// paginate later than the ordinary score, so restore the reading position
// from whichever callback first sees finished pages, and only once.
Book.prototype.restoreReturnPage=function(pager){
 var anchor=this._returnPage;
 if(!anchor||!pager||!(pager.info().count>0))return;
 this._returnPage=null;
 if(!Number.isInteger(anchor.event)||!pager.revealOrdinal||!pager.revealOrdinal(anchor.event,true))
  pager.go(Number(anchor.page)||0,false);
};
Book.prototype.openMiniMixer=function(anchor){
 if(this._score&&this._score.openMiniMixer)return this._score.openMiniMixer(anchor);
 if(this._videoMixer){this._videoMixer.show({anchor:anchor});return;}
 var source=name(this.wiki,this.activeItem);
 this._videoMixer=require("$:/plugins/huwiki/abc/floating-mixer.js").mount({host:this.host,wiki:this.wiki,title:source,source:"",videoOnly:true,initiallyVisible:false,initialFloating:false,onTransportState:function(playing){if(anchor){anchor.textContent=playing?"⏸":"▶";anchor.title=playing?"Pause · YouTube":"Afspil · YouTube";anchor.setAttribute("aria-label",anchor.title);anchor.setAttribute("aria-pressed",String(playing));}}});
 this._videoMixer.show({anchor:anchor});
};
Book.prototype.onSwipeStart=function(event){
 this._swipe=null;
 if(this._pdfPager||event.pointerType!=="touch"||!event.isPrimary||!event.target||!event.target.closest(".huwrep-book-stage")||
  event.target.closest(".huwabc-turn-surface,button,input,select,textarea,a,[contenteditable=true]"))return;
 this._swipe={id:event.pointerId,x:event.clientX,y:event.clientY};
};
Book.prototype.onSwipeEnd=function(event){
 var start=this._swipe;this._swipe=null;
 if(!start||start.id!==event.pointerId)return;
 var dx=event.clientX-start.x,dy=event.clientY-start.y;
 if(Math.abs(dx)>85&&Math.abs(dx)>Math.abs(dy)*1.4)this.turn(dx>0?-1:1);
};
Book.prototype.pager=function(){
 var v=sheetReader(this);if(v)return scrollPager(v);
 if(this._songPlayer)return this._songPlayer.getPager?this._songPlayer.getPager():this._songPlayer.pager;
 if(this._pdfPager)return this._pdfPager;
 if(this._score&&this._score._readingPages&&!this._score._pager)return this._score._readingPages;
 return this._score&&this._score._pager&&this._score._pager.element&&this._score._pager.element.isConnected?
  this._score._pager:null;
};
Book.prototype.openScoreEditor=function(){
 var score=this._score;if(!score)return;
 if(score._reader&&score._reader.openEditor){score._reader.openEditor();return;}
 // Chord sheets use the compact player, but edit through the same native
 // draft handoff so returning restores this number and its music stand.
 var arrangement=this._songPlayer&&this._songPlayer.getArrangement&&this._songPlayer.getArrangement();
 var editTitle=arrangement&&arrangement.sourceTitle||score.title;
 this.wiki.addTiddler(new $tw.Tiddler({title:"$:/temp/huwiki/abc/edit-focus",text:JSON.stringify({title:editTitle,fromNodebog:true})}));
 this.dispatchEvent({type:"tm-edit-tiddler",param:editTitle,tiddlerTitle:editTitle});
};
Book.prototype.updatePageChoice=function(info){
 var select=this._pageSelect;if(!select)return;
 var count=Math.max(0,Number(info&&info.count)||0);
 select.hidden=!count;select.disabled=!count;
 if(this._pageStatus)this._pageStatus.hidden=!!count||!!(info&&info.external);
 if(select._pageCount!==count){
  select.textContent="";select._pageCount=count;
  for(var i=0;i<count;i++)select.appendChild(choice(this.document,String(i),"Side "+(i+1)+" / "+count));
 }
 if(count){var value=String(Math.max(0,Math.min(count-1,Number(info.activePage||info.page||1)-1)));if(select.value!==value)select.value=value;}
};
Book.prototype.setFullscreen=function(active,requestNative){
 var host=this.host;
 var viewport=sheetReader(this),mark=null;
 if(viewport&&viewport.clientHeight&&viewport.scrollTop>0){
  var top=viewport.getBoundingClientRect().top;
  mark=Array.from(viewport.querySelectorAll('.huwabc-annotation-song-row,.huwabc-chord-overview-row')).find(function(n){return n.offsetHeight&&n.getBoundingClientRect().bottom>top+3;});
 }
 host.classList.toggle("huwrep-book-fullscreen",active);
 if(mark){
  var delta=Math.min(0,mark.getBoundingClientRect().top-top),win=this._win;
  function restore(){
   if(!mark.isConnected||host.classList.contains('huwrep-book-fullscreen')!==active)return;
   viewport.scrollTop+=mark.getBoundingClientRect().top-viewport.getBoundingClientRect().top-Math.max(delta,4-mark.offsetHeight);
  }
  win.requestAnimationFrame(function(){restore();win.requestAnimationFrame(restore);});
 }
 var settings=host.querySelector(".huwrep-session-settings");
 if(settings)settings.open=false;
 var controls=host.querySelector(".huwrep-reading-controls");
 host.classList.remove("huwrep-show-reading-controls");
 if(controls)controls.setAttribute("aria-expanded","false");
 var back=host.querySelector('.sanghu-back');
 if(back){back.title=active?'Tilbage til sangen':back.dataset.returnTitle;back.setAttribute('aria-label',back.title);back.textContent='←';}
 var button=host.querySelector(".huwrep-book-fullscreen-button");
 if(button){
  button.textContent=active?"✕":"⛶";
  button.title=active?"Luk fuldskærm":"Fuldskærm";
  button.setAttribute("aria-label",button.title);
  button.setAttribute("aria-pressed",String(active));
 }
 if(this._fullscreen){
  if(active)this._fullscreen.enter(!!requestNative);
  else this._fullscreen.exit();
 }
 this.updateMode();
 return active;
};
Book.prototype.placeSongSelector=function(){
 // The compact top-right menu owns the selector in normal and fullscreen mode.
 if(this._songViewMenu&&this._songViewMenu.isConnected)return;
 var selector=this.host.querySelector('.huwrep-book-song-view');if(!selector)return;
 var active=this.host.classList.contains('huwrep-book-fullscreen'),dock=this.host.querySelector('.huwrep-book-song-view-dock');
 if(active){
  if(!dock){dock=el(this.document,'div','huwrep-book-song-view-dock');dock.style.cssText='padding:4px 8px;flex:0 0 auto;min-width:0';this._toolbar.after(dock);}
  dock.hidden=false;if(selector.parentNode!==dock)dock.appendChild(selector);selector.style.width='100%';
 }else{
  var row=this.host.querySelector('.huwrep-book-agreement');if(row&&selector.parentNode!==row)row.appendChild(selector);
  selector.style.width='';if(dock)dock.hidden=true;
 }
};
Book.prototype.updateMode=function(){
 if(!this.host||!this.host.isConnected||!this._win)return;
 Array.from(this.host.querySelectorAll('details[open].huwrep-session-settings,details[open].huwrep-note-settings,details[open].huwrep-song-views-menu')).forEach(function(menu){if(menu.reposition)menu.reposition();});
 var width=this._win.innerWidth,height=this._win.innerHeight;
 var mode=Layout.mode(this.preference,width,height),selector;
 var pager=this.pager();
 var desk=this._applyScoreDesk&&this._applyScoreDesk(pager,mode);
 var settingsMode=this.host.querySelector('.huwrep-book-view');
 if(settingsMode)settingsMode.hidden=!!desk;
 if(this._songSession){
  this.placeSongSelector();
  var selected=this._songSession.choices.find(function(choice){return choice.id===this._songSession.view;},this);
  if(pager&&selected&&selected.kind==='pdf'&&pager.setSpread)pager.setSpread(mode==='spread'?2:1);
  else if(!desk&&pager&&selected&&selected.kind==='notation'&&pager.setView&&pager.info().mode!==mode)pager.setView(mode);
  if(this._displayMode)this._displayMode.hidden=true;
  var layoutPicker=this.host.querySelector('.huwrep-book-view');
  if(layoutPicker)layoutPicker.hidden=!!desk||!selected||!['notation','pdf'].includes(selected.kind);
  if(pager){this.applyEntry(pager);this.restoreReturnPage(pager);}this.updateNavigation();return;
 }
 if(!pager){this.updateNavigation();return;}
 if(this._pdfPager){
  if(pager.setSpread)pager.setSpread(mode==="spread"?2:1);
  if(pager.setFullscreen)pager.setFullscreen(this.host.classList.contains("huwrep-book-fullscreen"));
  this.updatePDFStatus();this.updateNavigation();return;
 }
 this.host.classList.toggle('huwrep-book-one-page',pager.info().count===1);
 selector=!desk&&pager===this._score._pager&&!this._scoreOwnsLayout&&pager.element.querySelector(".huwabc-page-select");
 if(selector&&selector.value!==mode){
  selector.value=mode;
  selector.dispatchEvent(new this._win.Event("change",{bubbles:true}));
 }
 if(this._displayMode){
  this._displayMode.hidden=!!desk;
  this._displayMode.textContent=mode==="spread"?"To sider":"Én side";
 }
 this.applyEntry(pager);
 this.restoreReturnPage(pager);
 this.updateNavigation();
};
Book.prototype.updateNavigation=function(){
 if(!this._previousPage||!this._nextPage)return;
 var all=this._entries||[],index=all.indexOf(this.activeItem),pager=this.pager(),info=pager&&pager.info(),ready=!pager||!!info.count;
 this.updatePageChoice(info);
 this._previousPage.hidden=this._nextPage.hidden=!!(info&&info.external);
 if(this._pageSelect){
  var foot=this._pageSelect.parentNode;
  // A single standalone page has no page navigation. Keep navigation between songs in a real set.
  if(foot){
   foot.style.removeProperty('display');
   foot.hidden=all.length<=1&&(!info||!!info.external||Number(info.count)<=1);
  }
 }
 this._previousPage.disabled=!ready||index<=0&&(!info||info.page<=1);
 this._nextPage.disabled=!ready||index>=all.length-1&&(!info||info.page+info.shown-1>=info.count);
 if(!pager&&this._pageStatus)this._pageStatus.textContent=(index+1)+" / "+all.length;
 if(info&&info.count&&this._pageStatus){var text="Side "+info.page+(info.shown>1?"–"+Math.min(info.count,info.page+info.shown-1):"")+" / "+info.count;if(this._pageStatus.textContent!==text)this._pageStatus.textContent=text;}
};
Book.prototype.updatePDFStatus=function(){
 var pager=this._pdfPager;if(!pager||!this.host)return;
 var info=pager.info();this.host.classList.toggle('huwrep-book-one-page',info.count===1);
 if(this._displayMode)this._displayMode.hidden=!!info.external;
 if(this._displayMode)this._displayMode.textContent=info.mode==="spread"?"To sider":"Én side";
 if(this._pageStatus)this._pageStatus.textContent=info.count?"Side "+info.page+(info.shown>1?"–"+Math.min(info.count,info.page+info.shown-1):"")+" / "+info.count:"PDF-noderne indlæses …";
 this.applyEntry(pager);
};
Book.prototype.turn=function(delta){
 var all=this._entries||(this.pieceTitle?[this.pieceTitle]:model.entries(this.wiki,this.setlistTitle));
 var i=all.indexOf(this.activeItem),pager=this.pager();
 if(i<0)return false;
 if(!pager){
  if(this._score&&this._selectedNotation&&this._selectedNotation.abc)return false;
  return this.changeSong(delta,delta<0);
 }
 var info=pager.info();if(info.external)return false;
 var target=Layout.direction(info.page,info.count,info.shown,delta,i,all.length);
 if(target.kind==="page"){
  if(delta>0)pager.next();else pager.previous();
  this.updateNavigation();return true;
 }
 if(target.kind==="song")return this.changeSong(delta,delta<0);
 if(target.kind==="unready"&&this._pageStatus)this._pageStatus.textContent="Noderne indlæses …";
 return false;
};
Book.prototype.applyPractice=function(){
 var score=this._score,control=score&&score._accompControls;
 if(!control||!control.config||!control.setConfig)return;
 if(!this._practiceBaseline||!this._practiceWasEnabled){
  // Preserve the original mix, without modifying its tiddler.
  this._practiceBaseline=JSON.parse(JSON.stringify(control.config()));
 }
 var chosen=this.practiceMuteByItem[this.activeItem]||"";
 var token=JSON.stringify({enabled:this.practiceEnabled,metro:this.practiceMetronome,
  mute:chosen,item:this.activeItem});
 if(this._practiceAppliedKey===token)return;
 var next=Practice.overlay(this._practiceBaseline,{
  enabled:this.practiceEnabled,metronome:this.practiceMetronome,voice:chosen
 });
 this._practiceAppliedKey=token;
 this._practiceWasEnabled=!!this.practiceEnabled;
 // The existing ABC mixer updates independent GainNodes during playback,
 // including the metronome channel. The score's visual clock is untouched.
 control.setConfig(next,false);
 if(this._practiceControls&&this._practiceControls.status){
  this._practiceControls.status.textContent=this.practiceEnabled?
   (chosen?"Den valgte stemme er lydløs. ":"Alle noterede stemmer kan høres. ")+
   (this.practiceMetronome?"Metronom til. ":"Metronom fra. ")+
   "Nodefølget fortsætter under afspilning.":
   "Øvetilstand er slået fra. Den almindelige lydblanding er gendannet.";
 }
};
Book.prototype.syncPracticeVoices=function(){
 if(!this._practiceControls||!this._practiceScoreHost)return;
 var voices=Array.from(this._practiceScoreHost.querySelectorAll(".huwabc-voice-row[data-voice-index]"))
  .map(function(row){return {id:row.getAttribute("data-voice-index"),
   name:(row.querySelector(".huwabc-voice-name")||row).textContent.trim()};})
  .filter(function(v){return /^(?:0|[1-9]\d*)$/.test(v.id);});
 if(!voices.length)return;
 var signature=voices.map(function(v){return v.id+":"+v.name;}).join("|");
 if(this._practiceVoiceSignature===signature)return;
 this._practiceVoiceSignature=signature;
 var select=this._practiceControls.voice,doc=this.document,selected=this.practiceMuteByItem[this.activeItem]||"";
 select.textContent="";
 select.appendChild(choice(doc,"","Ingen – alle stemmer høres"));
 voices.forEach(function(v){select.appendChild(choice(doc,v.id,v.name));});
 if(selected&&!voices.some(function(v){return v.id===selected;})){
  this.practiceMuteByItem[this.activeItem]="";selected="";
 }
 select.value=this.practiceEnabled?selected:"";
 this.applyPractice();
};
Book.prototype.practicePanel=function(doc){
 var self=this,box=el(doc,"details","huwrep-book-practice");
 box.open=!!this.practiceOpen;
 box.appendChild(el(doc,"summary","","Spil selv · dæmp en stemme"));
 box.addEventListener("toggle",function(){self.practiceOpen=box.open;});
 var controls=el(doc,"div","huwrep-book-practice-controls");
 var enabledLabel=el(doc,"label","huwrep-book-practice-check");
 var enabled=el(doc,"input");enabled.type="checkbox";enabled.checked=!!this.practiceEnabled;
 enabledLabel.append(enabled,doc.createTextNode(" Øvetilstand aktiv"));controls.appendChild(enabledLabel);
 var metronomeLabel=el(doc,"label","huwrep-book-practice-check");
 var metronome=el(doc,"input");metronome.type="checkbox";
 metronome.checked=!!this.practiceMetronome;metronome.disabled=!this.practiceEnabled;
 metronomeLabel.append(metronome,doc.createTextNode(" Metronom"));controls.appendChild(metronomeLabel);
 var muteLabel=el(doc,"label","huwrep-book-practice-voice");
 muteLabel.appendChild(el(doc,"span","","Spil selv – dæmp denne stemme"));
 var voice=el(doc,"select","huwrep-input");
 voice.setAttribute("aria-label","Music Minus One: vælge stemme der skal være lydløs");
 voice.appendChild(choice(doc,"","Ingen – alle stemmer høres"));
 voice.value=this.practiceEnabled?(this.practiceMuteByItem[this.activeItem]||""):"";
 muteLabel.appendChild(voice);controls.appendChild(muteLabel);
 var status=el(doc,"p","huwrep-muted","Vælg metronom og en stemme. Nodefølget fortsætter, selv om stemmen er lydløs.");
 status.setAttribute("role","status");controls.appendChild(status);
 box.appendChild(controls);
 this._practiceControls={enabled:enabled,metronome:metronome,voice:voice,status:status};
 enabled.addEventListener("change",function(){
  self.practiceEnabled=enabled.checked;metronome.disabled=!self.practiceEnabled;
  voice.value=self.practiceEnabled?(self.practiceMuteByItem[self.activeItem]||""):"";
  self._practiceAppliedKey=null;self.applyPractice();
 });
 metronome.addEventListener("change",function(){
  self.practiceMetronome=metronome.checked;self._practiceAppliedKey=null;self.applyPractice();
 });
 voice.addEventListener("change",function(){
  self.practiceMuteByItem[self.activeItem]=voice.value;
  if(voice.value!==""){self.practiceEnabled=true;enabled.checked=true;metronome.disabled=false;}
  self._practiceAppliedKey=null;self.applyPractice();
 });
 return box;
};
Book.prototype.mountPageFooter=function(){
 var self=this,doc=this.document;
 var footer=el(doc,"nav","huwrep-book-footer");footer.setAttribute("aria-label","Sider og numre");var anchor=this._toolbar.querySelector(".huwrep-book-fullscreen-button");if(anchor)this._toolbar.insertBefore(footer,anchor);else this._toolbar.appendChild(footer);
 var prev=icon(doc,"Forrige side / nummer","‹",function(){self.turn(-1);},'huwrep-book-page-turn');
 var next=icon(doc,"Næste side / nummer","›",function(){self.turn(1);},'huwrep-book-page-turn');
 this._pageStatus=el(doc,"span","huwrep-muted huwrep-book-page-status","Sidevisning følger iPadens skærmretning");
 var pageChoice=this._pageSelect=el(doc,"select","huwrep-input huwrep-book-page-select");pageChoice.setAttribute("aria-label","Vælg side");pageChoice.hidden=true;pageChoice.disabled=true;
 pageChoice.addEventListener("change",function(){
  var pager=self.pager();if(!pager||!pager.info().count)return;
  var page=Number(pageChoice.value);
  if(pager.selectPage)pager.selectPage(page);else pager.go(page,true);
  self.updateNavigation();
 });
 this._previousPage=prev;this._nextPage=next;
 footer.append(prev,pageChoice,this._pageStatus,next);

};
Book.prototype.mountSongPlayer=function(stage,source,agreement,choices,selected){
 var self=this,wiki=this.wiki,doc=this.document,title=source.fields.title;
 var session=this._songSession={title:title,fields:source.fields,choices:choices,view:selected,agreement:agreement},token=this._mixerToken;
 if(isSheet(session))this.host.classList.add('sanghu-reader');
 var scoreHost=el(doc,'div','huwrep-book-score huwrep-book-song');stage.appendChild(scoreHost);this._scoreHost=scoreHost;
 var wait=el(doc,'p','huwrep-muted','Indlæser afspiller …');scoreHost.appendChild(wait);
 var wrapper=this._score={title:title,_playlistMixerPending:true,getMiniMixer:function(){return wrapper._minimalPlayer&&wrapper._minimalPlayer.getMiniMixer();},onDestroy:function(){if(wrapper._minimalPlayer)wrapper._minimalPlayer.destroy();wrapper._minimalPlayer=null;},
  openMiniMixer:function(anchor){return wrapper._minimalPlayer&&wrapper._minimalPlayer.openMixer(anchor);},
  openPrintPreview:function(context){var player=wrapper._minimalPlayer;if(!player)return false;if(player.openPrintPreview)return player.openPrintPreview(context);var pager=player.getPager?player.getPager():player.pager;return !!(pager&&pager.openPrintPreview&&pager.openPrintPreview(require('$:/plugins/huwiki/abc/jazz-font.js').css(),null,context));},
  refresh:function(changed){
   if(!wrapper._minimalPlayer)return false;
   var active=wrapper._minimalPlayer.getArrangement&&wrapper._minimalPlayer.getArrangement();
   if(active&&active.external&&changed[active.sourceTitle]){wrapper._minimalPlayer.refreshArrangement();self.updateSongAgreement(self._selectedNotation);}
   if(!changed[title])return false;
   var current=wiki.getTiddler(title);if(!current)return false;
   var Refresh=require('$:/plugins/huwiki/abc/refresh-policy.js'),plan=Refresh.plan(session.fields,current.fields);
   session.fields=current.fields;
   if(plan.source||plan.score||plan.audio||plan.live||plan.pages||plan.controls){
    wrapper._minimalPlayer.update(current.fields,current.fields['abc-source'],plan);
   }
   return false;
  }};
 Object.defineProperty(wrapper,'_pager',{get:function(){return wrapper._minimalPlayer&&(wrapper._minimalPlayer.getPager?wrapper._minimalPlayer.getPager():wrapper._minimalPlayer.pager);}});
 this.children=[];
 require('$:/plugins/huwiki/abc/loader.js').load().then(function(ABC){
  if(self._songSession!==session||self._mixerToken!==token||!scoreHost.isConnected)return;
  session.ABC=ABC;
  var current=wiki.getTiddler(title)||source;
  wait.remove();
  var player=require('$:/plugins/huwiki/abc/minimal-player.js').mount(scoreHost,{
   ABC:ABC,source:current.fields['abc-source'],fields:current.fields,wiki:wiki,
   prepareArrangement:function(resolved){
    var notation=model.availableViews(wiki,title).find(function(view){return view.songView===resolved.viewId;})||self._selectedNotation;
    session.agreement=model.effective(wiki,self.setlistTitle,self.activeItem,notation);
    var prepared=LiveScore.apply(ABC,resolved.source,session.agreement);
    return {source:prepared.source,fields:Object.assign({},resolved.fields,{'abc-source':prepared.source})};
   },
   onArrangementChange:function(){self.updateSongAgreement(self._selectedNotation);},
   audio:true,showTitle:false,paged:true,controlsHost:self._toolbar,shortcutHost:self.host,instrumentView:self._instrumentView,
   followChordsOnly:current.fields['repertoire-sheet-format']==='chords'||current.fields['abc-chords-overview']==='yes',
   onMixerReady:function(){self.syncPlaylistMixer();},sidebarMixer:true,mixerButton:true,mixerTitle:title,songView:session.view,songViewControls:false,
   onPageState:function(){if(self._songSession===session){self.restoreReturnPage(self.pager());self.updateNavigation();}},
   onMixerChange:function(config){var t=wiki.getTiddler(title);if(t)wiki.addTiddler(new $tw.Tiddler(t,{'abc-accompaniment':JSON.stringify(require('$:/plugins/huwiki/abc/accompaniment.js').clean(config))}));},
   onTempoSave:function(change,sourceTitle){
    var saved=model.saveTempo(wiki,self.setlistTitle,self.activeItem,sourceTitle,change);if(!saved.length)return;
    // The player already plays this tempo. Show it here without rebuilding the book.
    self._tempoSaved=saved;
    var fresh=wiki.getTiddler(title);
    if(fresh&&self._songPlayer){session.fields=fresh.fields;self._canonicalSong=fresh;self._songPlayer.update(fresh.fields,fresh.fields['abc-source'],{});}
    self.updateSongAgreement(self._selectedNotation);
   },
   isCurrent:function(){return self._songSession===session&&self._mixerToken===token&&scoreHost.isConnected;}
  });
  self._songPlayer=wrapper._minimalPlayer=player;
  if(isSheet(session)){
   var v=scoreHost.querySelector('.huwabc-page-viewport');
   if(v){
    var syncPages=function(){if(self._songSession===session)self.updateNavigation();};
    v.addEventListener('scroll',syncPages,{passive:true});
    if(self._win.ResizeObserver){self._sheetObserver=new self._win.ResizeObserver(syncPages);self._sheetObserver.observe(v);self._sheetObserver.observe(v.firstElementChild);}
   }
  }
  player.setSongView(session.view);wrapper._playlistMixerPending=false;self.syncPlaylistMixer();self.updateSongAgreement(self._selectedNotation);
  if(self._syncScoreLayout)self._syncScoreLayout(session.choices.find(function(choice){return choice.id===session.view;}));
  if(session.revealProjector){session.revealProjector();session.revealProjector=null;}
  self.updateMode();
 }).catch(function(error){if(self._songSession===session){wait.textContent='Afspilleren kunne ikke indlæses: '+error.message;wait.classList.add('huwrep-error');if(!wait.isConnected)scoreHost.appendChild(wait);}});
};
Book.prototype.mountScore=function(scoreHost,sourceTitle,agreement,row,audioOnly){
 var self=this,doc=this.document,wiki=this.wiki,host=this.host;
 this._practiceVoiceSignature="";
 try{
  var Score=require("$:/plugins/huwiki/abc/score-widget.js")["huwiki-abc"];
  var source=wiki.getTiddler(sourceTitle),f=source&&source.fields||{};
  // Three presentations share the same source, media and T/Y alignment.
  // Chord and lyric screens are both the compact complete-chord renderer.
  var songMode=songModeFor(this,f);
  var chordDisplay=songMode==="lyrics"||songMode==="chords";
  var tree={type:"huwiki-abc",attributes:{tiddler:{type:"string",value:sourceTitle},view:{type:"string",value:chordDisplay?"chords":"full"},embedded:{type:"string",value:"yes"},audio:{type:"string",value:"all"},"show-title":{type:"string",value:"no"}}};
  this._score=new Score(tree,{wiki:wiki,parentWidget:this,document:doc});
  if(!audioOnly&&!chordDisplay)this._score._repertoireLayout=(layouts(wiki).get(sourceTitle)||{}).layout;
  this._score._songView=songMode;
  if(!audioOnly)this.connectReadingPages(this._score);
  this._score._instrumentView=this._instrumentView;
  this._score._repertoireTransport=this._toolbar;
  this._score._repertoireSettings=this._performance.element;
  this._score._repertoireScore=function(ABC,abcSource){
   try{var prepared=LiveScore.apply(ABC,abcSource,agreement);if(self._scoreError){self._scoreError.remove();self._scoreError=null;}return prepared.source;}
   catch(error){if(!self._scoreError){self._scoreError=el(doc,"span","huwrep-book-transform-error");self._scoreError.setAttribute("role","alert");row.appendChild(self._scoreError);}self._scoreError.textContent="Spilleaftalen kunne ikke anvendes: "+error.message;return abcSource;}
  };
  this._score._onPlaylistMixerReady=function(){self.syncPlaylistMixer();};
  this.children=[this._score];this._score.render(scoreHost,null);
  // The book owns reading/fullscreen. Never enter a second fullscreen layer
  // whose Vis/Øv mode would hide the shared player and the book's controls.
  if(this._score._reader&&this._score._reader.active)this._score._reader.exit({notify:false});
  this._scoreHost=scoreHost;
  var audio=this._performance.attach(this._score,scoreHost);
  this._practiceScoreHost=audio||scoreHost;
  var win=this._win;
  if(win&&win.MutationObserver){
   var sync=function(){
    var moved=self._performance&&self._performance.attach(self._score,scoreHost);
    if(moved){self._practiceScoreHost=moved;if(self._soundObserver){self._soundObserver.disconnect();self._soundObserver.observe(moved,{childList:true,subtree:true});}}
    self.syncPlaylistMixer();self.updateMode();self.syncPracticeVoices();self.applyPractice();
   };
   this._observer=new win.MutationObserver(sync);this._observer.observe(scoreHost,{childList:true,subtree:true});
   if(audio){this._soundObserver=new win.MutationObserver(sync);this._soundObserver.observe(audio,{childList:true,subtree:true});}
  }
  this.updateMode();this.syncPracticeVoices();this.applyPractice();
 }catch(error){
  if(this._score){try{this._score.onDestroy();}catch(ignore){}this._score=null;}this.children=[];
  scoreHost.appendChild(el(doc,"p","huwrep-muted","Noderne kunne ikke vises: "+error.message));
  if(this._performance)this._performance.element.appendChild(el(doc,"p","huwrep-error","Afspilleren kunne ikke indlæses: "+error.message));
 }
};
// In a one-part repertoire tune the instrument-view object is shared with the
// existing ♯ menu. This caption is personal, never a saved concert agreement.
Book.prototype.updateSingleNotationMarker=function(){
 var badge=this._singleNotationBadge,view=this._instrumentView;
 if(!badge||!view||typeof view.current!=='function')return;
 var current=view.current(),parts=[],shift=Number(current.semitones)||0;
 if(current.id&&current.id!=='c')parts.push(current.button||current.id);
 if(current.capo)parts.push('Capo '+current.capo);
 if(current.transpose)parts.push((current.transpose>0?'+':'')+current.transpose+' halvtoner');
 if(current.tab&&current.tab!=='off')parts.push('Tabulatur');
 badge.textContent='';
 badge.hidden=!parts.length;
 if(parts.length)badge.appendChild(el(this.document,'span','huwabc-notation-badge','Melodistemme · '+parts.join(' · ')+' · '+(shift?'Noder ≠ klang · lyd uændret':'Lyd uændret')));
};
Book.prototype.renderPracticeNotes=function(){
 var self=this,doc=this.document,wiki=this.wiki,item=wiki.getTiddler(this.activeItem);
 if(!item)return;
 var title=item.fields.title,source=wiki.getTiddler(name(wiki,title)),field='repertoire-practice-notes';
 var value=String(item.fields[field]!==undefined?item.fields[field]:source&&source.fields[field]||'');
 var drafts=this._practiceNoteDrafts||(this._practiceNoteDrafts=Object.create(null));
 var hasDraft=Object.prototype.hasOwnProperty.call(drafts,title),draft=hasDraft?drafts[title]:value;
 var panel=el(doc,'section','huwrep-practice-notes');
 panel.appendChild(el(doc,'h3','','Det skal vi arbejde med'));
 var preview=el(doc,'p','huwrep-practice-notes-text',value||'Ingen noter til næste prøve endnu.');panel.appendChild(preview);
 var edit=el(doc,'details','huwrep-practice-notes-edit');edit.appendChild(el(doc,'summary','','Skriv noter'));
 var input=el(doc,'textarea','huwrep-input');input.rows=3;input.value=draft;input.placeholder='Noter, spørgsmål og steder til næste prøve';input.setAttribute('aria-label','Noter til næste prøve');edit.appendChild(input);
 var actions=el(doc,'div','huwrep-inline'),status=el(doc,'span','huwrep-muted huwrep-note-save-status');status.setAttribute('role','status');
 if(hasDraft&&draft.trim()!==value){edit.open=true;status.textContent='Ikke gemt';}
 input.addEventListener('input',function(){drafts[title]=input.value;status.textContent=input.value.trim()===value?'':'Ikke gemt';});
 actions.appendChild(btn(doc,'Gem noter',function(){
  var current=wiki.getTiddler(title);if(!current)return;
  value=input.value.trim();
  var saved=new $tw.Tiddler(current,{[field]:value});
  self._practiceNoteSave={title:title,fields:JSON.stringify(saved.fields)};
  wiki.addTiddler(saved);delete drafts[title];preview.textContent=value||'Ingen noter til næste prøve endnu.';status.textContent='Gemt';edit.open=false;
 }));actions.appendChild(status);edit.appendChild(actions);panel.appendChild(edit);this.host.appendChild(panel);
};
Book.prototype.draw=function(){
 var self=this,doc=this.document,wiki=this.wiki,host=this.host;
 if(!host||this._editReturn)return;
 this.disposeScore();host.textContent="";this._singleNotationBadge=null;
 this._scoreOwnsLayout=false;
 this._pageStatus=null;this._pageSelect=null;
 var sets=model.collections(wiki);
 if(!this.pieceTitle&&!sets.some(function(s){return s.fields.title===self.setlistTitle;}))
  this.setlistTitle=sets.length?sets[0].fields.title:"";
 var set=this.pieceTitle?null:model.collection(wiki,this.setlistTitle),all=this.pieceTitle?[this.pieceTitle]:set?model.entries(wiki,this.setlistTitle):[];
 var reading=model.readingPreferences(wiki,this.setlistTitle);
 this._readingPreferenceText=wiki.getTiddlerText(model.readingPreferenceTitle(this.setlistTitle),'');
 this._entries=all;this._previousPage=null;this._nextPage=null;
 this._setOrder=setOrder.read(wiki,this.setlistTitle);this._reorderNavigation=null;
 if(all.indexOf(this.activeItem)<0)this.activeItem=all.length?all[0]:"";
 this._instrumentView=null;
 try{
  var library=require('$:/plugins/huwiki/abc/instrument-view.js'),viewSet=this.pieceTitle?'':this.setlistTitle,viewItem=this.activeItem;
  if(library.create)this._instrumentView=library.create(Object.assign({id:library.current().id},model.notationSettings(wiki,viewSet,viewItem)),function(value){
   model.setNotationSettings(wiki,viewSet,viewItem,value);
   self.updateSingleNotationMarker();
   var saved=viewSet&&wiki.getTiddler(viewSet);self._notationSavedSet=saved?JSON.stringify(saved.fields):null;
  });
 }catch(ignore){}
 var index=all.indexOf(this.activeItem);
 var externalSongs=null;
 for(var p=host.parentNode;p&&!externalSongs;p=p.parentNode)if(p.stSongNavigation&&Array.isArray(p.stSongNavigation.items))externalSongs=p.stSongNavigation;
 var repertoirePicker=!!this.pieceTitle&&!externalSongs;
 var titleItems=externalSongs?externalSongs.items:repertoirePicker?Array.from(new Set(this.titleChoices(all).concat((wiki.filterTiddlers?wiki.filterTiddlers('[field:repertoire-kind[piece]] [tag[RepertoireMelodi]] [has[esb-filer]] [tag[Musik]has[abc-source]]'):[]).filter(function(id){var t=wiki.getTiddler(id);return id.indexOf('$:/')!==0&&t&&!t.fields['draft.of']&&!t.fields['repertoire-work-title'];})))).sort(function(a,b){return shortName(wiki,a).localeCompare(shortName(wiki,b),'da');}):all;
 var titleIndex=externalSongs?externalSongs.activeIndex:repertoirePicker?titleItems.indexOf(this.pieceTitle):index;
 var pickerLabel=repertoirePicker?'Vælg nummer i repertoiret':'Vælg nummer i sættet';
 var toolbar=this._toolbar=el(doc,"header","huwrep-book-header huwrep-compact-header");host.appendChild(toolbar);
 var home='MusikWiki – Start',current=this.getVariable?this.getVariable('currentTiddler'):this.activeItem;
 var history=wiki.getTiddlerData&&wiki.getTiddlerData('$:/HistoryList',[])||[];
 var openTitles=wiki.getTiddlerList?wiki.getTiddlerList('$:/StoryList'):[];
 var recent=Array.isArray(history)?history.map(function(h){return h.title;}):[];
 var indexOfSong=recent.lastIndexOf(current);
 var target=recent.slice(0,indexOfSong<0?recent.length:indexOfSong).reverse().find(function(t){
  return t&&t!==current&&!t.startsWith('$:/')&&openTitles.indexOf(t)!==-1&&wiki.tiddlerExists(t);
 })||home;
 var back=icon(doc,'Tilbage til '+target,'←',function(){
  if(host.classList.contains('huwrep-book-fullscreen')){self.setFullscreen(false);return;}
  self.leave(target);
 },'sanghu-back');
 back.dataset.returnTitle='Tilbage til '+target;
 toolbar.appendChild(back);
 host.classList.remove("huwrep-show-reading-controls");
 var fullscreen=host.classList.contains("huwrep-book-fullscreen");
 var fullScreenButton=icon(doc,fullscreen?"Luk fuldskærm":"Fuldskærm",fullscreen?"✕":"⛶",function(){
  var active=!host.classList.contains("huwrep-book-fullscreen");self.setFullscreen(active,active);
 },"huwrep-book-fullscreen-button");
 fullScreenButton.setAttribute("aria-pressed",String(fullscreen));
 toolbar.appendChild(fullScreenButton);
 var settings=el(doc,"details","huwrep-session-settings"),settingsSummary=el(doc,"summary","","⋯");
 settingsSummary.title="Visning og udskrift";settingsSummary.setAttribute("aria-label","Visning og udskrift");settings.appendChild(settingsSummary);
 var settingsBody=el(doc,"div","huwrep-session-settings-body");settings.appendChild(settingsBody);toolbar.appendChild(settings);
 bindBookPopup(settings,settingsBody,host,370,'right');
 // One entry opens the active score immediately; publication scope belongs
 // inside the preview, never in an absolutely positioned submenu.
 function journalSheet(){
 for(let n=self.parentDomNode;n;n=n.parentNode)if(n.stSongNavigation?.showSheet)return n.stSongNavigation.showSheet;
 }
 function printContext(scope,instrumentId){
  var choices=[{value:'piece',label:'Dette nummer'}];
  var selectedCollection=wiki.getTiddler(self.setlistTitle),knownOrchestra=selectedCollection&&(selectedCollection.fields['repertoire-kind']==='orchestra'?selectedCollection.fields.title:selectedCollection.fields['orchestra-title']);
  var orchestras=model.orchestras(wiki).filter(function(o){return knownOrchestra?o.fields.title===knownOrchestra:!self.pieceTitle||model.items(wiki,o.fields.title).some(function(item){return item.fields['music-title']===self.pieceTitle;});});
  if(!orchestras.length&&!knownOrchestra)orchestras=model.orchestras(wiki);
  orchestras.forEach(function(o){
 choices.push({value:'ark-all:'+encodeURIComponent(o.fields.title),label:'Sangark · hele repertoiret'+(orchestras.length>1?' · '+(o.fields.name||o.fields.title):'')});
 choices.push({value:'repertoire:'+encodeURIComponent(o.fields.title),label:'Noder · hele repertoiret'+(orchestras.length>1?' · '+(o.fields.name||o.fields.title):'')});});
  if(!self.pieceTitle){if(!selectedCollection||selectedCollection.fields['repertoire-kind']!=='orchestra')choices.push({value:'set',label:'Hele sættets noder'});if(selectedCollection&&selectedCollection.fields['repertoire-kind']==='setlist')choices.push({value:'sangark',label:'Sangark · hele sættet'});choices.push({value:'agreements',label:selectedCollection&&selectedCollection.fields['repertoire-kind']==='orchestra'?'Repertoireoversigt og aftaler':'Sætliste og aftaler'});}
  if(journalSheet())choices.splice(1,0,{value:'journal-sheet',label:'Sangark · hele sangtimen'});
 choices.push({value:'cues',label:'Stiknoder og stemmer…'});
  var context={value:scope||'piece',choices:choices,beforeOpen:function(){self.setFullscreen(false);},onChange:function(value){choosePrint(value,instrumentId);}};
  if(scope==='set'||String(scope).startsWith('repertoire:')){
   context.instrumentLabel=scope==='set'?'Tonehøjde for hele sættet':'Tonehøjde for hele repertoiret';
   context.instrumentId=instrumentId||'current';
   context.instrumentOptions=[['current','Hvert nummers nodeindstillinger'],['c','C-partitur · klingende toner'],['written','Skrevne stemmer · instrumenternes egne tonearter'],['bb','Hele partituret +2 halvtoner (B♭)'],['eb','Hele partituret −3 halvtoner (E♭)'],['ebalto','Hele partituret +9 halvtoner (E♭ alto)']];
   context.onInstrument=function(value){choosePrint(scope,value);};
  }
  return context;
 }
 function choosePrint(scope,instrumentId){
 if(String(scope).startsWith('ark-all:')){settings.open=false;self.setFullscreen(false);wiki.setText('$:/temp/huwiki/sangark-set','text',undefined,decodeURIComponent(scope.slice(8)));self.navigate('Sangark');return}
 if(scope==='journal-sheet'){settings.open=false;self.setFullscreen(false);journalSheet()();return}
 if(scope==='piece'&&plainPanel?.isConnected&&printContext('piece').choices.some(c=>c.value.startsWith('ark-all:')||c.value==='journal-sheet'||c.value==='sangark')){
 let dialog=doc.createElement('dialog');dialog.style.cssText='padding:18px;border:1px solid #acc7bc;border-radius:10px';
 function action(txt,fn){let button=doc.createElement('button');button.textContent=txt;button.style.cssText='display:block;width:100%;margin:6px 0;padding:10px;color:#164e3e;background:#edf6f1;border:1px solid #aac5ba;border-radius:6px';button.onclick=()=>{dialog.close();fn()};dialog.appendChild(button)}
 action('Dette nummer · Sangtekst',()=>plainPanel.printText());
 for(let c of printContext('piece').choices.filter(c=>c.value.startsWith('ark-all:')))action(c.label,()=>choosePrint(c.value));
 if(journalSheet()||set?.fields['repertoire-kind']==='setlist')action(journalSheet()?'Sangark · hele sangtimen':'Sangark · hele sættet',()=>choosePrint(journalSheet()?'journal-sheet':'sangark'));
 action('Annuller',()=>{});doc.body.appendChild(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();return
 }
  if(plainPanel&&plainPanel.isConnected&&scope==='piece'){if(plainPanel.printText)plainPanel.printText();return;}
  settings.open=false;
  if(scope==='sangark'){self.setFullscreen(false);wiki.setText('$:/temp/huwiki/sangark-set','text',undefined,self.setlistTitle);self.navigate('Sangark');return;}
  if(scope==='cues'){self.setFullscreen(false);if(self.pieceTitle){wiki.setText('$:/temp/huwiki/abc/cue-selection','text',undefined,self.pieceTitle);self.navigate(Printing.cueLabel(wiki)==='Cue sheets and parts'?'Cue sheets and parts':'Stiknoder');}else Printing.cues(wiki,self.setlistTitle,self);return;}
  if(scope==='set'||scope==='agreements'||String(scope).startsWith('repertoire:')){
   self.setFullscreen(false);
   var result=Printing.open(wiki,String(scope).startsWith('repertoire:')?decodeURIComponent(scope.slice(11)):self.setlistTitle,self,{scores:scope!=='agreements',instrumentId:instrumentId||'current',printContext:printContext(scope,instrumentId)});
   if(result&&result.error&&self._win&&self._win.alert)self._win.alert(result.error);
   return;
  }
  var context=printContext('piece');
  var player=self._songPlayer;
  if(player&&player.openPrintPreview&&player.openPrintPreview(context))return;
  if(isSheet(self._songSession))return songPrint(self,context);
  if(self._selectedNotation&&self._selectedNotation.pdf){if(self._selectedNotation.pdf.startsWith('https://drive.google.com/file/d/')){self._win.open(self._selectedNotation.pdf.replace('/preview','/view'),'_blank','noopener');return;}Printing.singlePdf(self,self._selectedNotation.pdf,shortName(wiki,self.activeItem),context);return;}
  printDisplayedScore(self,context);
 }
 var printButton=icon(doc,'Udskriv','',function(){choosePrint('piece');},'huwrep-print-score');
 printButton.innerHTML=printerIcon;
 printButton.setAttribute('aria-label','Udskriv');toolbar.insertBefore(printButton,settings);
 if(set&&set.fields['repertoire-kind']==='setlist')settingsBody.appendChild(btn(doc,'Sangark · hele sættet',function(){choosePrint('sangark');},'ark-set'));
 settingsBody.appendChild(btn(doc,'Gem PDF',function(){choosePrint('piece');},'huwrep-save-pdf'));
 if(!this.pieceTitle&&wiki.getTiddler("$:/plugins/huwiki/site-publisher"))settingsBody.appendChild(btn(doc,"Udgiv site",function(){
  self.setFullscreen(false);
  var result=Printing.open(wiki,self.setlistTitle,self,{scores:true,site:true,instrumentId:"current"});
  if(result&&result.error&&self._win&&self._win.alert)self._win.alert(result.error);
 }));
 var selector=el(doc,"select","huwrep-input huwrep-book-select");
 selector.setAttribute("aria-label","Vælg sætliste");
 sets.forEach(function(s){
  var orch=wiki.getTiddler(s.fields["orchestra-title"]);
  selector.appendChild(choice(doc,s.fields.title,(orch?.fields.name||"Orkester")+" · "+(s.fields.name||s.fields.title)));
 });
 selector.value=this.setlistTitle;
 selector.addEventListener("change",function(){self.selectSetlist(this.value);});
 if(!this.pieceTitle)settingsBody.appendChild(selector);
 var folderView=el(doc,"select","huwrep-input huwrep-book-folder-view");folderView.setAttribute("aria-label","Visning for hele nodemappen");
 var folderRoles=new Map();all.forEach(function(id){model.availableViews(wiki,id).forEach(function(v){if(!/^rehearsal-video-/.test(v.role)&&!folderRoles.has(v.role))folderRoles.set(v.role,v.label);});});
 var currentRole=this._youtubeView?"youtube":reading.role||set&&set.fields["repertoire-source-role"]||wiki.getTiddlerText("$:/config/maans/repertoire/default-source-role","");
 if(!currentRole){var automatic=choice(doc,"","Foretrukken visning · efter nummerets noder");automatic.disabled=true;folderView.appendChild(automatic);}
 ["lyrics","chords","notation","leadsheet","guitar","chord-stabs","score","abc","pdf","recording","youtube"].concat(Array.from(folderRoles.keys())).filter(function(role,i,allRoles){return allRoles.indexOf(role)===i;}).forEach(function(role){if(folderRoles.has(role))folderView.appendChild(choice(doc,role,"Foretrukken visning · "+folderRoles.get(role)));});
 if(currentRole&&!folderRoles.has(currentRole)){var unavailable=choice(doc,currentRole,"Visning · "+(model.viewLabels[currentRole]||currentRole)+" (ikke tilgængelig)");unavailable.disabled=true;folderView.appendChild(unavailable);}
 folderView.value=currentRole;folderView.addEventListener("change",function(){self.changeFolderView(folderView.value);});if(!this.pieceTitle)settingsBody.appendChild(folderView);
 var mode=el(doc,"select","huwrep-input huwrep-book-view");
 mode.setAttribute("aria-label","Sider ad gangen");
 [["auto","Sidelayout · automatisk"],["single","Sidelayout · én side"],["spread","Sidelayout · to sider"]].forEach(function(x){mode.appendChild(choice(doc,x[0],x[1]));});
 mode.value=this.preference;
 mode.addEventListener("change",function(){
  self.preference=this.value;
  wiki.addTiddler(new $tw.Tiddler({title:MODE,type:"text/plain",text:this.value}));
  self.updateMode();
 });
 settingsBody.appendChild(mode);
 this._displayMode=el(doc,"span","huwrep-muted huwrep-book-mode","");settingsBody.appendChild(this._displayMode);
 settingsBody.appendChild(btn(doc,"Redigér sætlister og spilleaftaler",function(){self.leave("Repertoire – Sætlister");}));
 var header=el(doc,"div","huwrep-book-heading");toolbar.appendChild(header);
 if(!all.length){
  header.appendChild(el(doc,"h2","","Sætlisten er tom"));
  host.appendChild(el(doc,"p","huwrep-muted","Vælg en sætliste med numre i Repertoireværkstedet."));
  return;
 }
 var titleHeading=el(doc,"h2",""),activeTitle=shortName(wiki,this.activeItem);
 var listToggle=null;
 if(titleItems.length>1){
  header.classList.add('huwrep-book-heading-picker');
  listToggle=el(doc,'button','huwrep-song-title-toggle');listToggle.type='button';
  listToggle.title=pickerLabel;listToggle.setAttribute('aria-label',activeTitle+' · '+pickerLabel);listToggle.setAttribute('aria-expanded','false');
  listToggle.appendChild(el(doc,'span','huwrep-song-title-text',activeTitle));
  var titleCaret=el(doc,'span','huwrep-song-title-caret','▾');titleCaret.setAttribute('aria-hidden','true');listToggle.appendChild(titleCaret);
  titleHeading.appendChild(listToggle);
 }else titleHeading.textContent=activeTitle;
 header.appendChild(titleHeading);
 var songPosition=el(doc,"span","huwrep-muted",(titleIndex+1)+" / "+titleItems.length+" numre");header.appendChild(songPosition);
 if(all.length>1){
  var songNav=el(doc,"nav","huwrep-song-nav");songNav.setAttribute("aria-label","Numre i sættet");
  [-1,1].forEach(function(delta){
   var item=self.adjacentItem(delta),label=delta<0?"Forrige nummer":"Næste nummer",direction=delta<0?"prev":"next";
   var button=icon(doc,label+(item?" · "+shortName(wiki,item):""),delta<0?"⏮︎":"⏭︎",function(){
    if(self.changeSong(delta,false)){
     var group=self.host.querySelector(".huwrep-song-nav");
     var focus=group&&(group.querySelector(".huwrep-song-"+direction+":enabled")||group.querySelector("button:enabled"));
     if(focus)focus.focus({preventScroll:true});
    }
   },"huwrep-song-"+direction);
   button.disabled=!item;songNav.appendChild(button);
  });
  toolbar.appendChild(songNav);
 }
 var listBox=el(doc,"aside","huwrep-book-list");listBox.hidden=true;
 listBox.setAttribute("aria-label",repertoirePicker?"Numre i repertoiret":"Numre i den aktuelle sætliste");host.appendChild(listBox);
 var closeTitleList=function(returnFocus){
  listBox.hidden=true;if(listToggle){listToggle.setAttribute('aria-expanded','false');if(returnFocus)listToggle.focus({preventScroll:true});}
 };
 if(listToggle){
  listToggle.addEventListener('click',function(){
   if(!listBox.hidden){closeTitleList(false);return;}
   settings.open=false;host.querySelectorAll('details.huwrep-song-views-menu[open],details.huwrep-note-settings[open]').forEach(function(menu){menu.open=false;});
   listBox.hidden=false;listToggle.setAttribute('aria-expanded','true');
   // Align the drawer with the title and use the actual toolbar height after wrapping.
   var h=host.getBoundingClientRect(),t=listToggle.getBoundingClientRect(),bar=toolbar.getBoundingClientRect(),width=Math.min(360,h.width-16);
   listBox.style.left=Math.max(8,Math.min(t.left-h.left,h.width-width-8))+'px';listBox.style.right='auto';listBox.style.top=(bar.bottom-h.top+4)+'px';
   listBox.style.maxHeight=Math.max(96,Math.min(h.bottom,doc.defaultView.innerHeight)-bar.bottom-8)+'px';
   search.focus({preventScroll:true});
   var selected=list.querySelector('[aria-current=true]');if(selected){var lr=list.getBoundingClientRect(),sr=selected.getBoundingClientRect();if(sr.top<lr.top||sr.bottom>lr.bottom)list.scrollTop+=sr.top-lr.top;}
  });
 }
 this._dismissPopups=require("$:/plugins/huwiki/abc/popup-behavior.js").bind(host,{
  detailsSelector:".huwrep-session-settings[open],.huwrep-note-settings[open],.huwrep-song-views-menu[open]",
  onPointer:function(target){if(!listBox.contains(target)&&(!listToggle||!listToggle.contains(target)))closeTitleList(false);}
 });

 var title=el(doc,"div","huwrep-book-list-heading");
 title.appendChild(el(doc,"strong","",repertoirePicker?"Numre i repertoiret":"Numre i sætlisten"));
 title.appendChild(btn(doc,"Luk ×",function(){closeTitleList(true);}));
 listBox.appendChild(title);
 var search=el(doc,"input","huwrep-input huwrep-book-list-search");
 search.type="search";search.placeholder="Find et nummer…";
 search.setAttribute("aria-label","Søg i sætlisten");
 listBox.appendChild(search);
 var list=el(doc,"nav","huwrep-book-list-items");listBox.appendChild(list);
 titleItems.forEach(function(id,i){
  var b=btn(doc,(repertoirePicker?'':(i+1)+". ")+shortName(wiki,id),function(){
   closeTitleList(false);if(repertoirePicker){if(id!==self.pieceTitle)self.leave(id);else listToggle.focus();}else if(externalSongs){if(i!==titleIndex)externalSongs.select(i);else listToggle.focus();}else if(id!==self.activeItem){self.selectItem(id,false);var nextTitle=self.host.querySelector('.huwrep-song-title-toggle');if(nextTitle)nextTitle.focus({preventScroll:true});}else if(listToggle)listToggle.focus();
  },i===titleIndex?"huwrep-primary":"");
  b.setAttribute("aria-current",i===titleIndex?"true":"false");
  b.dataset.item=id;
  if(repertoirePicker){var sf=wiki.getTiddler(id).fields;b.dataset.search=[b.textContent,sf['esb-nr']||'',sf['dgi-nr']?'DGI '+sf['dgi-nr']:''].join(' ');}
  list.appendChild(b);
 });
 this._reorderNavigation=(externalSongs||repertoirePicker)?null:function(items){
  var buttons=new Map(Array.from(list.children).map(function(button){return [button.dataset.item,button];}));
  items.forEach(function(id,i){
   var button=buttons.get(id);if(!button)return;
   button.textContent=(i+1)+". "+shortName(wiki,id);
   list.appendChild(button);
  });
  songPosition.textContent=(items.indexOf(self.activeItem)+1)+" / "+items.length+" numre";
  [[-1,"prev","Forrige nummer"],[1,"next","Næste nummer"]].forEach(function(spec){
   var button=toolbar.querySelector(".huwrep-song-"+spec[1]);if(!button)return;
   var item=self.adjacentItem(spec[0]),label=spec[2]+(item?" · "+shortName(wiki,item):"");
   button.disabled=!item;button.title=label;button.setAttribute("aria-label",label);
  });
  self.updateNavigation();
 };
 search.addEventListener("input",function(){
  var q=search.value.trim().toLocaleLowerCase();
  Array.from(list.children).forEach(function(b){b.hidden=!(b.dataset.search||b.textContent).toLocaleLowerCase().includes(q);});
 });
 var row=el(doc,"div","huwrep-book-agreement"),agreement=model.effective(wiki,this.setlistTitle,this.activeItem);
 var agreementSource=wiki.getTiddler(name(wiki,this.activeItem)),agreementFields=agreementSource&&agreementSource.fields||{};
 if(agreement.key)row.appendChild(el(doc,"span","huwrep-book-agreement-key",(Number(agreementFields["repertoire-capo"])>0?"Greb: ":"Toneart: ")+agreement.key));
 if(agreement.tempo)row.appendChild(el(doc,"span","huwrep-book-agreement-tempo","Tempo: "+agreement.tempo));
 if(agreement.form)row.appendChild(el(doc,"span","huwrep-book-form","Form: "+agreement.form));
 if(agreement.instrumentation)row.appendChild(el(doc,"span","huwrep-book-form","Instrumentering: "+agreement.instrumentation));
 if(agreement.notationAgreement)row.appendChild(el(doc,"span","huwrep-book-form huwrep-book-notation-agreement","Nodeaftale: "+agreement.notationAgreement));
 if(agreement.cues)row.appendChild(el(doc,"span","huwrep-book-form","Tegn: "+agreement.cues));
 if(row.childNodes.length){row.insertBefore(el(doc,'h3','huwrep-agreement-heading','Det har vi aftalt'),row.firstChild);host.appendChild(row);}
 var stage=el(doc,"main","huwrep-book-stage");host.appendChild(stage);
 var source=wiki.getTiddler(name(wiki,this.activeItem)),f=source&&source.fields;
 var notation=source?model.presentation(wiki,this.setlistTitle,this.activeItem):{abc:false,pdf:"",role:"",format:""};
 var variants=source?model.availableViews(wiki,source):[];
 this._notationSignature=notationSignature(variants);
 // A video choice in a tune book follows navigation without rewriting song overrides.
 if(this._youtubeView&&!this.pieceTitle)notation=variants.find(function(v){return v.role==="youtube";})||{abc:false,pdf:"",role:"youtube",format:"youtube",missing:true};
 if(this.pieceTitle){
  var wanted=this.singleRole||f["repertoire-song-default-view"]||wiki.getTiddlerText("$:/config/maans/repertoire/default-source-role","");
  var linkedScore=wanted==="score"&&f["repertoire-score-source"]&&variants.find(function(v){return v.role==="abc"&&v.sourceTitle===f["repertoire-score-source"];});
  notation=variants.find(function(v){return v.role===wanted;})||linkedScore||variants.find(function(v){return v.role==="leadsheet";})||variants[0]||{abc:false,pdf:"",role:"",format:"",missing:true};
 }
 if(notation.label&&!notation.missing)settingsBody.appendChild(el(doc,"span","huwrep-book-source-caption","Visning: "+notation.label));

 this.renderPracticeNotes();
 if(notation.format==='recording'){
  if(!row.childNodes.length){row.appendChild(el(doc,'h3','huwrep-agreement-heading','Det har vi aftalt'));row.appendChild(el(doc,'span','huwrep-muted','Ingen aftaler endnu.'));}
  host.insertBefore(row,host.querySelector('.huwrep-practice-notes'));
 }
 var hasNotation=!!(notation.abc||notation.pdf);
 printButton.hidden=!hasNotation;mode.hidden=!hasNotation;this._displayMode.hidden=!hasNotation;
 var savePdf=settingsBody.querySelector('.huwrep-save-pdf');if(savePdf)savePdf.hidden=!hasNotation;
 host.classList.toggle('huwrep-recording-active',notation.format==='recording');
 host.classList.toggle('huwrep-video-active',notation.role==='youtube');
 var overrides={};try{overrides=JSON.parse(set&&set.fields["repertoire-overrides"]||"{}");}catch(ignore){}
 var itemRole=this.pieceTitle?notation.role:this._youtubeView?"youtube":Object.prototype.hasOwnProperty.call(reading.items,this.activeItem)?reading.items[this.activeItem]:overrides[this.activeItem]&&overrides[this.activeItem].sourceRole||"";
 var directViews=wiki.getTiddlerText("$:/config/huwiki/repertoire/ViewMenu","")==="direct";
 var plainPanel=null;
 var plainStyle=el(doc,'style','','.huw-plain-mode .huwrep-book-footer,.huw-plain-mode .huwrep-book-source-caption,.huw-plain-mode .huwrep-note-settings{display:none!important}');host.appendChild(plainStyle);
 if(source||variants.length||notation.role){
  var sourceSelect=el(doc,"select","huwrep-input huwrep-book-source");sourceSelect.setAttribute("aria-label","Visning for dette nummer");
  if(!this.pieceTitle)sourceSelect.appendChild(choice(doc,"","Følg mappens foretrukne visning"));
  variants.forEach(function(v){sourceSelect.appendChild(choice(doc,v.role,directViews?v.label:materialLabel(wiki,v,variants)));});
  if(itemRole&&!variants.some(function(v){return v.role===itemRole;})){var unavailable=choice(doc,itemRole,"Dette nummer · "+(model.viewLabels[itemRole]||itemRole)+" (ikke tilgængelig)");unavailable.disabled=true;sourceSelect.appendChild(unavailable);}
  if(!(sourceSelect.options||sourceSelect.children).length)sourceSelect.appendChild(choice(doc,'','Standard'));
 if(plainSong(wiki,f).length)sourceSelect.appendChild(choice(doc,'plain-text','Sangtekst'));
 var originalPrint=printButton.hidden;
 sourceSelect.value=itemRole;sourceSelect.addEventListener("change",function(){
  if(plainPanel){plainPanel.remove();plainPanel=null;stage.style.removeProperty('display');host.classList.remove('huw-plain-mode');printButton.hidden=originalPrint;if(savePdf)savePdf.hidden=originalPrint;}
  if(sourceSelect.value==='plain-text'){
   var current=wiki.getTiddler(f.title).fields,blocks=plainSong(wiki,current);
   plainPanel=showPlain(doc,stage,current,blocks);
   stage.style.setProperty('display','none','important');host.classList.add('huw-plain-mode');
   printButton.hidden=!blocks.length;if(savePdf)savePdf.hidden=!blocks.length;
   settings.open=false;host.classList.remove('huwrep-show-reading-controls');return;
  }
  self.changeItemView(sourceSelect.value);
 });settingsBody.insertBefore(sourceSelect,settingsBody.firstChild);
 }
   if(sourceSelect&&directViews){
    var viewMenu=el(doc,'details','huwrep-song-views-menu');
    viewMenu.style.cssText='position:relative;display:inline-flex;z-index:140;flex:0 0 auto';
    var viewToggle=el(doc,'summary','huwrep-button huwrep-song-views-toggle','Visning ▾');
    sourceSelect.addEventListener('change',function(){viewMenu.open=false;});
    viewToggle.setAttribute('aria-label','Vælg visning');
    viewToggle.title='Vælg visning';
    viewToggle.style.cssText='cursor:pointer;list-style:none;padding:7px 12px;min-width:40px;text-align:center';
    var viewPanel=el(doc,'div','huwrep-song-views-panel');
    viewPanel.style.cssText='position:absolute;left:0;right:auto;top:100%;margin-top:5px;width:min(388px,85vw);box-sizing:border-box;overflow:auto;background:#fff;border:1px solid #aac2b5;border-radius:8px;box-shadow:0 6px 24px #0002;padding:4px;display:flex;flex-direction:column;gap:2px;color:#23483d';
    viewPanel.setAttribute('role','group');viewPanel.setAttribute('aria-label','Visninger');
    // Keep the underlying selection and its existing change event as the single
    // source of truth; the first click now opens actual choices, not a second selector.
    sourceSelect.hidden=true;if(sourceSelect.style.setProperty)sourceSelect.style.setProperty('display','none','important');else sourceSelect.style.display='none';
    function syncViewOptions(){
     viewPanel.textContent='';
     Array.from(sourceSelect.options||sourceSelect.children).forEach(function(option){
      var selected=option.value===sourceSelect.value,button=btn(doc,'',function(event){
       viewMenu.open=false;
       if(sourceSelect.value!==option.value){
        sourceSelect.value=option.value;
        sourceSelect.dispatchEvent(new doc.defaultView.Event('change',{bubbles:true}));
       }
       if(event.detail===0&&viewToggle.isConnected)viewToggle.focus({preventScroll:true});
      },'huwrep-direct-view-option');
      button.dataset.view=option.value;button.disabled=option.disabled;
      button.style.cssText='display:flex;align-items:center;gap:10px;width:100%;min-height:42px;touch-action:manipulation;padding:8px 10px;text-align:left;white-space:normal;line-height:1.3;border-radius:5px;border:1px solid transparent;background:'+(selected?'#e4f0e9':'transparent')+';color:#23483d;font-weight:'+(selected?'600':'400');
      if(selected)button.setAttribute('aria-current','true');
      var mark=el(doc,'span','huwrep-view-check',selected?'✓':'');mark.style.cssText='flex:0 0 16px;text-align:center';mark.setAttribute('aria-hidden','true');
      button.appendChild(mark);button.appendChild(el(doc,'span','',option.textContent));viewPanel.appendChild(button);
     });
     var activeRole=sourceSelect.value||self._selectedNotation&&self._selectedNotation.role||notation.role;
     var active=variants.find(function(v){return v.role===activeRole;});
     if(active&&active.abc&&active.sourceTitle){
      var edit=btn(doc,'Redigér valgt ABC',function(){viewMenu.open=false;self.openScoreEditor();},'huwrep-direct-view-option');
      edit.style.cssText='text-align:left;padding:9px 10px;margin-top:3px;border-top:1px solid #d5e0dc';viewPanel.appendChild(edit);
      if(active.sourceTitle!==f.title){
       var sourceLink=btn(doc,'Åbn arbejdsark · tekst og noter',function(){viewMenu.open=false;self.navigate(active.sourceTitle);},'huwrep-direct-view-option');
       sourceLink.style.cssText='text-align:left;padding:9px 10px';viewPanel.appendChild(sourceLink);
      }
     }
    }
    syncViewOptions();
    // Build the choices before opening so a delayed toggle cannot replace a pressed button.
    viewToggle.addEventListener('click',function(){if(!viewMenu.open)syncViewOptions();});
    var placeViews=bindBookPopup(viewMenu,viewPanel,host,388,'left');
    viewMenu.addEventListener('toggle',function(){
     if(viewMenu.open){settings.open=false;host.classList.remove('huwrep-show-reading-controls');placeViews();}
    });
    settings.addEventListener('toggle',function(){if(settings.open)viewMenu.open=false;});
    // Outside pointer presses already close the menu. A focus change can precede a touch click.
    viewMenu.addEventListener('keydown',function(e){
     if(!viewMenu.open||!['ArrowDown','ArrowUp'].includes(e.key))return;
     var buttons=Array.from(viewPanel.querySelectorAll('button:not(:disabled)')),index=buttons.indexOf(doc.activeElement);
     if(!buttons.length)return;
     e.preventDefault();e.stopPropagation();buttons[index<0?(e.key==='ArrowDown'?0:buttons.length-1):(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
    });
    viewMenu.appendChild(viewToggle);viewMenu.appendChild(viewPanel);viewMenu.appendChild(sourceSelect);
    toolbar.insertBefore(viewMenu,settings);this._songViewMenu=viewMenu;
    var oldCaption=settingsBody.querySelector('.huwrep-book-source-caption');if(oldCaption)oldCaption.remove();
   }

 // Drive video editor belongs to the per-song settings and is also available
 // when the score is using the fast song-view controller below.
 if(source){
  var driveEdit=el(doc,'details','huwrep-video-edit');
  driveEdit.appendChild(el(doc,'summary','','Videoer på Google Drev'));
  var driveLabel=el(doc,'label','','Én video pr. linje: navn | original | optimeret MP4 | format | sekunder (sidste tre valgfri)');
  var driveInput=el(doc,'textarea','huwrep-input');driveInput.rows=4;
  driveInput.placeholder='Øvevideo | originalt Drev-link | MP4-link';
  driveInput.value=model.driveVideos(wiki,source).map(function(clip){return String(clip.label||'Video på Drev').replace(/[\r\n|]/g,' ')+' | '+model.driveVideoURL(clip,false)+(model.validDriveId(clip.mp4Id)?' | '+model.driveVideoURL({id:clip.mp4Id,resourceKey:clip.mp4ResourceKey},false):' | ')+' | '+(clip.aspect||'')+' | '+(clip.durationSeconds||'');}).join('\n');
  driveLabel.appendChild(driveInput);driveEdit.appendChild(driveLabel);
  var driveError=el(doc,'p','huwrep-error');driveError.setAttribute('role','alert');driveEdit.appendChild(driveError);
  driveEdit.appendChild(btn(doc,'Gem videovisninger',function(){try{model.setDriveVideos(wiki,source.fields.title,driveInput.value);self.draw();}catch(error){driveError.textContent=error.message;}}));
  settingsBody.appendChild(driveEdit);
 }
 // One canonical ABC stays mounted while its lyric/chart/PDF view changes.
 // Legacy single-part ABC+PDF songs use this path too, retaining their labels.
 var songChoices=source?SongViews.choices(wiki,f):[],canonicalAbc=f&&String(f['abc-source']||'').trim();
 var hasSongViews=(canonicalAbc||songChoices.some(function(v){return v.abcSource&&!SongViews.resolve(wiki,f,v).error;}))&&songChoices.length>1&&(f['repertoire-song-views']||
  notation.songKind==='bass'||notation.songKind==='grips'||!f['abc-ensemble-data']&&singlePartNotation({abc:true},f)&&songChoices.some(function(view){return view.kind==='pdf';}));
 if(hasSongViews&&notation.format!=='recording'&&notation.format!=='youtube'&&!notation.missing&&(!notation.abc||notation.sourceTitle===f.title||notation.songView)){
  var selectedSongView=songChoice(songChoices,notation);
  if(selectedSongView){
   this._selectedNotation=notation;this._performance=null;
   if(singlePartNotation({abc:true},SongViews.resolve(wiki,f,selectedSongView).fields)){
    var singlePart=true,noteFields=SongViews.resolve(wiki,f,selectedSongView).fields;
 var noteMenu=el(doc,"details","huwrep-note-settings"),noteSummary=el(doc,"summary","","♯");
 noteSummary.title="Nodeindstillinger · toneart, capo og tabulatur";noteSummary.setAttribute("aria-label",noteSummary.title);noteMenu.appendChild(noteSummary);
 var noteBody=el(doc,"div","huwrep-note-settings-body");noteMenu.appendChild(noteBody);if(singlePart)toolbar.insertBefore(noteMenu,settings);
 bindBookPopup(noteMenu,noteBody,host,340,'right');
 noteMenu.addEventListener("toggle",function(){if(noteMenu.open){settings.open=false;host.classList.remove("huwrep-show-reading-controls");}});
 settings.addEventListener("toggle",function(){if(settings.open)noteMenu.open=false;});
 noteMenu.addEventListener("keydown",function(event){if(event.key==="Escape"){noteMenu.open=false;noteSummary.focus();event.stopPropagation();}});
 if(singlePart){
  self._notationControls=(self._instrumentView||require("$:/plugins/huwiki/abc/instrument-view.js")).mount(noteBody,{wiki:wiki,key:noteFields["abc-key"]||(/^K:\s*(.+)$/m.exec(noteFields["abc-source"]||"")||[])[1]});
  noteBody.appendChild(el(doc,'small','huwrep-muted','Capo følger nummeret.'));

 }

    noteMenu.addEventListener('toggle',function(){if(noteMenu.open&&viewMenu)viewMenu.open=false;});
    if(viewMenu)viewMenu.addEventListener('toggle',function(){if(viewMenu.open)noteMenu.open=false;});
   }
   this._syncScoreLayout=mountScoreLayout(this,f,selectedSongView);
   this.mountSongPlayer(stage,source,agreement,songChoices,selectedSongView.id);
   addProjectorControls();
   this.mountPageFooter();this.updateMode();return;
  }
 }
 // Song presentation belongs in THIS Repertoire ⋯ menu, beside Noder · ABC.
 // Changing the mode never modifies the musician's source tiddler or cues.
 if(notation.abc){
  var songSourceTitle=notation.sourceTitle||source.fields.title;
  var songSource=wiki.getTiddler(songSourceTitle),songFields=songSource&&songSource.fields||{};
  if(songFields['abc-chords-overview']==='yes'&&(songFields['repertoire-audio-lyrics']||songFields['repertoire-lyrics-draft'])){
   var songView=el(doc,"select","huwrep-input huwrep-book-song-view");
   songView.setAttribute("aria-label","Visning af sangtekst og akkorder");
   [["notes","Noder · ABC"],["chords","Akkordoverblik"],["lyrics","Sangtekst + akkorder"]].forEach(function(pair){
    songView.appendChild(choice(doc,pair[0],pair[1]));
   });
   songView.value=this._songViews[songSourceTitle]||(songFields["repertoire-sheet-format"]==="chords"?"chords":"notes");
   songView.addEventListener("change",function(){
    var previous=self._songViews[songSourceTitle]||(songFields["repertoire-sheet-format"]==="chords"?"chords":"notes");
    self._songViews[songSourceTitle]=songView.value;
    wiki.addTiddler(new $tw.Tiddler({title:"$:/state/huwabc/song-view/"+songSourceTitle,
     type:"text/plain",text:songView.value==="chords"?"chords":"lyrics"}));
    // Both text/chord presentations are two layouts of the SAME mounted
    // chord reader. Switch in place so the current MP3 keeps playing.
    if(previous!=="notes"&&songView.value!=="notes"&&
       self._score&&self._score._minimalPlayer&&self._score._minimalPlayer.setSongView&&
       self._score._minimalPlayer.setSongView(songView.value)){
      settings.open=false;return;
    }
    self.draw();
   });
   settingsBody.insertBefore(songView,sourceSelect&&sourceSelect.parentNode===settingsBody?sourceSelect:settingsBody.firstChild);
   // One ABC source needs only the presentation selector. The source selector
   // would show a second identical "Noder · ABC" with no additional choice.
   // Preserve the source selector for pieces with genuinely different sources.
   if(sourceSelect&&!directViews&&variants.length===1&&variants[0].abc&&variants[0].role===notation.role){
    sourceSelect.remove();sourceSelect=null;
   }
  }
 }

 function addProjectorControls(){
  if(notation.abc||notation.pdf||f['repertoire-projector-slides']||f['repertoire-projector-slides-source']||f['repertoire-projector-slide-sources']){
   var projectorButton=btn(doc,'Vis projektor',function(){
    var reveal=function(){
     self.openMiniMixer(projectorButton);
     var mixer=self._score&&self._score.getMiniMixer&&self._score.getMiniMixer()||self._videoMixer;
     if(!mixer)return false;
     var slot=mixer.element&&mixer.element.closest('.gw-playlist-mixer');
     if(slot&&slot.setMixerExpanded)slot.setMixerExpanded(true);
     mixer.collapse(false);mixer.selectTab('projector');mixer.show({anchor:projectorButton});
     return true;
    };
    if(!reveal()&&self._songSession)self._songSession.revealProjector=reveal;
   },'huwrep-open-projector');
   projectorButton.title='Vis projektorens kontrolpanel';projectorButton.setAttribute('aria-label',projectorButton.title);
   projectorButton.textContent='';
   var projectorGlyph=el(doc,'span','huwrep-projector-glyph');
   projectorGlyph.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="13" rx="1"/><path d="M12 16v5m-4 0h8M3 19h18"/></svg>';
   projectorButton.appendChild(projectorGlyph);
   toolbar.insertBefore(projectorButton,settings);
   var projectorText=f['repertoire-projector-slides-source'];
   var lyricsTiddler=projectorText&&wiki.getTiddler(projectorText);
   if(lyricsTiddler&&lyricsTiddler.hasTag('Projektortekst')){
    toolbar.insertBefore(icon(doc,'Redigér projektortekst','✎',function(){
     self.setFullscreen(false);
     self.dispatchEvent({type:'tm-edit-tiddler',param:projectorText,tiddlerTitle:projectorText});
    },'huwrep-edit-projector-text'),settings);
   }
  }
 }
 if(notation.abc&&!directViews)toolbar.insertBefore(icon(doc,"Redigér ABC-noder","✎",function(){self.openScoreEditor();},"huwrep-edit-score"),settings);
 // The structured ABC reader owns its transport, parts and practice controls.
 // Keep this book's existing per-number source selector and PDF alternatives.
 var ensemble=notation.abc&&wiki.getTiddler(notation.sourceTitle||source.fields.title);
 if(ensemble&&ensemble.fields["repertoire-sheet-format"]!=="chords"&&(ensemble.fields["abc-ensemble-data"]||new Set(Array.from(String(ensemble.fields["abc-source"]||"").matchAll(/(?:^V:\s*|\[V:\s*)([^\s\]]+)/gm),function(m){return m[1];})).size>1)){
  addProjectorControls();
  this._selectedNotation=notation;this._scoreOwnsLayout=true;this._performance=null;
  mode.hidden=true;this._displayMode.hidden=true;
  var Score=require("$:/plugins/huwiki/abc/score-widget.js")["huwiki-abc"];
  var scoreHost=el(doc,"div","huwrep-book-score");stage.appendChild(scoreHost);
  this._score=new Score({type:"huwiki-abc",attributes:{tiddler:{type:"string",value:ensemble.fields.title},view:{type:"string",value:"minimal"}}},{wiki:wiki,parentWidget:this,document:doc});
  this.connectReadingPages(this._score);
  this._score._onPlaylistMixerReady=function(){self.syncPlaylistMixer();};
  this._score._printContext=printContext('piece');this.children=[this._score];this._score.render(scoreHost,null);this._scoreHost=scoreHost;
  this.updateMode();
  return;
 }
 var audioView=notation.format==="youtube"||notation.format==="recording"?null:notation.abc?notation:variants.find(function(v){return notation.role==="guitar"&&v.role==="chord-stabs"||notation.role==="score"&&v.role==="abc";})||variants.find(function(v){return v.role==="leadsheet";})||variants.find(function(v){return v.abc;});
 this._selectedNotation=notation;

 this._performance=Performance.create(this,notation,audioView);host.insertBefore(this._performance.element,stage);
 // Playback opens the mixer; no separate toolbar button is needed.
 if(!audioView&&notation.format!=="recording"&&model.video(wiki,source).id){
  var videoPlay=icon(doc,"Afspil · YouTube","▶",function(){
   if(self._video){self._video.toggle();return;}
   self.openMiniMixer(videoPlay);if(self._videoMixer){self._videoMixer.selectTab("youtube");self._videoMixer.togglePlayback();}
  },"huwrep-video-play");
  toolbar.insertBefore(videoPlay,settings);
 }
 var noteSource=notation.abc&&wiki.getTiddler(notation.sourceTitle||source.fields.title),noteFields=noteSource&&noteSource.fields||{};
 var singlePart=singlePartNotation(notation,noteFields);
 if(notation.abc&&!singlePart){try{self._instrumentView=require("$:/plugins/huwiki/abc/instrument-view.js").create({id:"c"});}catch(ignore){}}
 // A PDF audio source never grants editing tools for the visible PDF.
 var noteMenu=el(doc,"details","huwrep-note-settings"),noteSummary=el(doc,"summary","","♯");
 noteSummary.title="Nodeindstillinger · toneart, capo og tabulatur";noteSummary.setAttribute("aria-label",noteSummary.title);noteMenu.appendChild(noteSummary);
 var noteBody=el(doc,"div","huwrep-note-settings-body");noteMenu.appendChild(noteBody);if(singlePart)toolbar.insertBefore(noteMenu,settings);
 bindBookPopup(noteMenu,noteBody,host,340,'right');
 noteMenu.addEventListener("toggle",function(){if(noteMenu.open){settings.open=false;host.classList.remove("huwrep-show-reading-controls");}});
 settings.addEventListener("toggle",function(){if(settings.open)noteMenu.open=false;});
 noteMenu.addEventListener("keydown",function(event){if(event.key==="Escape"){noteMenu.open=false;noteSummary.focus();event.stopPropagation();}});
 if(singlePart){
  self._notationControls=(self._instrumentView||require("$:/plugins/huwiki/abc/instrument-view.js")).mount(noteBody,{wiki:wiki,key:noteFields["abc-key"]||(/^K:\s*(.+)$/m.exec(noteFields["abc-source"]||"")||[])[1]});
  noteBody.appendChild(el(doc,'small','huwrep-muted','Capo følger nummeret.'));

 }
 if(audioView){
  var readingControls=btn(doc,"Flere lydindstillinger",function(){
   var open=host.classList.toggle("huwrep-show-reading-controls");
   readingControls.setAttribute("aria-expanded",String(open));
   if(open){settings.open=false;noteMenu.open=false;}
  },"huwrep-reading-controls");
  readingControls.setAttribute("aria-expanded","false");
  settingsBody.appendChild(readingControls);
 }
 if(notation.abc){
  var fit=btn(doc,"Hele siden",function(){
   self.fitWholePage=host.classList.toggle("huwrep-fit-whole-page");
   fit.setAttribute("aria-pressed",String(self.fitWholePage));
  },"huwrep-reading-fit");
  fit.classList.add("huwrep-fit-page-button");
  host.classList.toggle("huwrep-fit-whole-page",!!this.fitWholePage);
  fit.setAttribute("aria-pressed",String(!!this.fitWholePage));
  settingsBody.appendChild(fit);
 }
 var selected=notation.format;
 // Keep video editing next to the other presentation choices.
 if(source){
  var videoEdit=el(doc,'details','huwrep-video-edit');videoEdit.appendChild(el(doc,'summary','',model.video(wiki,source).id?'Skift YouTube-video':'Tilføj YouTube-video'));
  var videoLabel=el(doc,'label','','Link til YouTube-video'),videoInput=el(doc,'input','huwrep-input');videoInput.type='url';videoInput.value=f['repertoire-youtube']||'';videoInput.placeholder='https://www.youtube.com/watch?v=…';videoInput.setAttribute('aria-label','Link til YouTube-video');videoLabel.appendChild(videoInput);videoEdit.appendChild(videoLabel);
  var videoError=el(doc,'p','huwrep-error');videoError.setAttribute('role','alert');videoEdit.appendChild(videoError);
  videoEdit.appendChild(btn(doc,'Gem videolink',function(){try{model.setVideo(wiki,source.fields.title,videoInput.value);self.draw();}catch(error){videoError.textContent=error.message;}}));settingsBody.appendChild(videoEdit);
 }
 if((selected==='recording'||selected==='youtube')&&!notation.missing&&this.activeItem){
  var abcView=variants.find(function(v){return v.abc;});
  if(abcView&&this.document.querySelector('.gw-playlist-mixer[data-active="yes"],.huwrep-playlist-mixer[data-active="yes"]')){
   var hiddenScore=el(doc,"div","huwrep-audio-only");hiddenScore.hidden=true;stage.appendChild(hiddenScore);
   this.mountScore(hiddenScore,abcView.sourceTitle||source.fields.title,agreement,row,true);
  }
 }
 if(selected==='recording'&&!notation.missing){
  this._performance.element.remove();
  this._recording=require('$:/plugins/huwiki/repertoire/recording-player.js').mount(stage,{wiki:wiki,recording:notation.recording,title:shortName(wiki,this.activeItem)});
 }else if(selected==='youtube'&&!notation.missing){
  this._performance.element.hidden=true;
  this._video=require('$:/plugins/huwiki/repertoire/youtube-video.js').mount(stage,{
   wiki:wiki,video:notation.video,title:shortName(wiki,this.activeItem),
   onPlay:function(){require('$:/plugins/huwiki/abc/playback.js').stopAll();},
   onState:function(playing){if(videoPlay){videoPlay.textContent=playing?"⏸":"▶";videoPlay.title=(playing?"Pause":"Afspil")+" · YouTube";videoPlay.setAttribute("aria-label",videoPlay.title);videoPlay.setAttribute("aria-pressed",String(playing));}}
  });
 }else if(notation.missing&&notation.role){
  stage.appendChild(el(doc,"p","huwrep-muted huwrep-book-source-unavailable",(model.viewLabels[notation.role]||"Denne nodevisning")+" findes endnu ikke til dette nummer. Vælg en af nummerets tilgængelige visninger ovenfor."));
 }else if(!notation.abc&&!notation.pdf&&selected!=="youtube"){
  this._performance.element.remove();
  stage.appendChild(el(doc,"p","huwrep-muted huwrep-book-source-unavailable","Her kan I samle optagelser, akkorder og noder til nummeret."));
  // Lyric-only repertoire items must remain readable in their nodebook.
  var draftLink=btn(doc,"Åbn sangens tekst og arbejdsudgave",function(){
   self.leave(source&&source.fields&&source.fields.title||name(wiki,self.activeItem));
  },"huwrep-song-draft-link");
  stage.appendChild(draftLink);
 }else if(selected==="pdf"&&notation.pdf){
  addProjectorControls();
  var pdfHost=el(doc,"section","huwrep-book-pdf");stage.appendChild(pdfHost);
  var PDF=require("$:/plugins/huwiki/repertoire/pdf-score.js");
  this._pdfPager=PDF.mount(pdfHost,{wiki:wiki,source:notation.pdf,title:shortName(wiki,this.activeItem),spread:Layout.mode(this.preference,this._win.innerWidth,this._win.innerHeight)==="spread"?2:1,
   adjacent:function(delta){var other=self.adjacentItem(delta);return other?shortName(wiki,other):null;},
   onState:function(){self.updatePDFStatus();self.updateNavigation();},onBoundary:function(direction){self.changeSong(direction,direction<0);},isFullscreen:function(){return host.classList.contains("huwrep-book-fullscreen");},onFullscreen:function(exit){return self.setFullscreen(!exit&&!host.classList.contains("huwrep-book-fullscreen"),!exit);}});
  if(audioView){var audioOnly=el(doc,"div","huwrep-audio-only");audioOnly.hidden=true;stage.appendChild(audioOnly);host.insertBefore(this.practicePanel(doc),stage);this.mountScore(audioOnly,audioView.sourceTitle,agreement,row,true);}
 }else if(notation.abc){
  host.insertBefore(this.practicePanel(doc),stage);
  var scoreHost=el(doc,"div","huwrep-book-score");stage.appendChild(scoreHost);
  if(singlePart&&songModeFor(this,noteFields)==='notes')mountScoreLayout(this,noteFields);
  this.mountScore(scoreHost,notation.sourceTitle||source.fields.title,agreement,row,false);
  if(singlePart){this._singleNotationBadge=el(doc,'div','huwabc-notation-badges');scoreHost.insertBefore(this._singleNotationBadge,scoreHost.firstChild);this.updateSingleNotationMarker();}
 }else{
  var imageTitle=f&&f["repertoire-image"]||"";
  var image=wiki.getTiddler(imageTitle)||source;
  var imageFields=image&&image.fields||{};
  var imageSrc="";
  if(/^image\//.test(imageFields.type||"")){
   var data=imageFields.text||"";
   if(/^data:image\//.test(data))imageSrc=data;
   else if(imageFields._canonical_uri&&/^https?:\/\//.test(imageFields._canonical_uri))imageSrc=imageFields._canonical_uri;
   else if(data&&!/^image\/svg\+xml$/.test(imageFields.type))imageSrc="data:"+imageFields.type+";base64,"+data;
   else if(data)imageSrc="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(data);
  }else if(imageTitle&&/^https?:\/\//.test(imageTitle)){imageSrc=imageTitle;}
  if(imageSrc){
   var img=el(doc,"img","huwrep-book-image");img.alt=shortName(wiki,this.activeItem);
   img.src=imageSrc;stage.appendChild(img);
  }else{
   stage.appendChild(el(doc,"p","huwrep-muted","Ingen ABC-noder eller scannet nodebillede knyttet til melodien. Aftalerne kan stadig læses her."));
  }
  if(source)stage.appendChild(btn(doc,"Åbn melodien",function(){self.navigate(source.fields.title);}));
 }
 this.mountPageFooter();
 var practice=host.querySelector(".huwrep-book-practice");if(practice)this._performance.element.appendChild(practice);
 this.updateMode();
};
Book.prototype.refresh=function(changed){
 changed=changed||{};
 if(changed["$:/temp/sangteam/playlist-item"]||changed["$:/temp/huwiki/repertoire/playlist-item"]){var before=this.activeItem,oldSet=this.setlistTitle;if(this.applyPlaylistSelection()&&(before!==this.activeItem||oldSet!==this.setlistTitle)){this.draw();return true;}}
 if(this._tempoSaved&&this._tempoSaved.some(function(title){return changed[title];})){
  var tempoSaved=this._tempoSaved;this._tempoSaved=null;changed=Object.assign({},changed);tempoSaved.forEach(function(title){delete changed[title];});
 }
 if(this._practiceNoteSave&&changed[this._practiceNoteSave.title]){
  var noteSave=this._practiceNoteSave,noteItem=this.wiki.getTiddler(noteSave.title);
  if(noteItem&&JSON.stringify(noteItem.fields)===noteSave.fields){changed=Object.assign({},changed);delete changed[noteSave.title];}
  this._practiceNoteSave=null;
 }
 if(changed[this.setlistTitle]&&this._notationSavedSet){
  var saved=this.wiki.getTiddler(this.setlistTitle);
  if(saved&&JSON.stringify(saved.fields)===this._notationSavedSet){changed=Object.assign({},changed);delete changed[this.setlistTitle];}
  this._notationSavedSet=null;
 }
 if(this._editReturn){
  var state=this._editReturn;
  if(state.pendingNavigation)return false;
  if(!state.draft||changed[state.draft]||changed[state.source]||changed[state.story])this.queueEditorCheck();
  return false;
 }
 var orderChanged=false;
 if(!this.pieceTitle&&changed[this.setlistTitle]&&this._reorderNavigation){
  var order=setOrder.read(this.wiki,this.setlistTitle);
  if(setOrder.isReorder(this._setOrder,order)){
   this._setOrder=order;this._entries=order.items;this._reorderNavigation(order.items);
   changed=Object.assign({},changed);delete changed[this.setlistTitle];
   orderChanged=true;
  }
 }
 var titles=Object.keys(changed||{});
 if(!this.pieceTitle&&changed[model.readingPreferenceTitle(this.setlistTitle)]&&this._readingPreferenceText!==this.wiki.getTiddlerText(model.readingPreferenceTitle(this.setlistTitle),'')){
  this._readingPreferenceText=this.wiki.getTiddlerText(model.readingPreferenceTitle(this.setlistTitle),'');
  if(this._songSession&&this.applySongPresentation())return true;
  this.draw();return true;}
 if(changed[this.setlistTitle]&&!this.pieceTitle){this.draw();return true;}
 if(titles.some(function(title){return title.indexOf("Repertoire/")===0;})){
  this.draw();return true;
 }
 if(changed["$:/config/maans/repertoire/default-source-role"]){this.draw();return true;}
 var canonicalTitle=name(this.wiki,this.activeItem),canonicalChanged=!!changed[canonicalTitle];
 if(canonicalChanged){
  var song=this.wiki.getTiddler(canonicalTitle),previous=this._canonicalSong;
  this._canonicalSong=song;
  // A mixer save must reach the score widget without rebuilding the Nodebog.
  if(song&&previous&&previous.fields.title===canonicalTitle&&
     previous.fields["abc-accompaniment"]!==song.fields["abc-accompaniment"]){
   var before=previous.getFieldStrings({exclude:["abc-accompaniment","modified","modifier"]});
   var after=song.getFieldStrings({exclude:["abc-accompaniment","modified","modifier"]});
   canonicalChanged=Object.keys(before).length!==Object.keys(after).length||
    Object.keys(before).some(function(field){return before[field]!==after[field];});
  }
 }
 // The mixer can add a YouTube reference on first use. Refresh the source
 // choices without destroying the ensemble player that is starting audio.
 if(canonicalChanged&&this._score&&this._score._minimalPlayer&&this._score._minimalPlayer.session){
  var currentViews=model.availableViews(this.wiki,canonicalTitle),sourceChoice=this.host.querySelector('.huwrep-book-source');
  if(currentViews.some(function(v){return v.role==='abc';})&&sourceChoice){
   var selectedRole=sourceChoice.value;
   sourceChoice.textContent='';
   if(!this.pieceTitle)sourceChoice.appendChild(choice(this.document,'','Følg mappens foretrukne visning'));
   currentViews.forEach(function(v){sourceChoice.appendChild(choice(sourceChoice.ownerDocument,v.role,this.wiki.getTiddlerText("$:/config/huwiki/repertoire/ViewMenu","")==="direct"?v.label:materialLabel(this.wiki,v,currentViews)));},this);
   if(plainSong(this.wiki,song&&song.fields).length)sourceChoice.appendChild(choice(this.document,'plain-text','Sangtekst'));sourceChoice.value=selectedRole;this._notationSignature=notationSignature(currentViews);

  }
 }
 if(canonicalChanged&&this._notationSignature!==notationSignature(model.availableViews(this.wiki,canonicalTitle))){this.draw();return true;}
 if(this._score&&this._score.title!==canonicalTitle&&canonicalChanged){this.draw();return true;}
 if(this._video&&canonicalChanged){this.draw();return true;}
 if(this._recording&&titles.some(function(title){return changed[title]&&(title===canonicalTitle?canonicalChanged:this._selectedNotation&&this._selectedNotation.recording&&title===this._selectedNotation.recording.sourceTitle);},this)){this.draw();return true;}
 if(this._pdfPager){
  var sourceTitle=name(this.wiki,this.activeItem),source=this.wiki.getTiddler(sourceTitle),asset=source&&source.fields["repertoire-pdf"];
  if(canonicalChanged||asset&&changed[asset]){this.draw();return true;}
 }
 if(this._score&&this._score.refresh){
  try{return !!this._score.refresh(changed)||orderChanged;}catch(_ignored){return orderChanged;}
 }
 return orderChanged;
};
Book.prototype._onKeyDown=function(event){
 if(this.document.body.classList.contains('huwabc-printing'))return;
 if(event.key==='Escape'){
  var titleList=this.host.querySelector('.huwrep-book-list:not([hidden])');if(titleList){titleList.hidden=true;var titleToggle=this.host.querySelector('.huwrep-song-title-toggle');if(titleToggle){titleToggle.setAttribute('aria-expanded','false');titleToggle.focus({preventScroll:true});}event.preventDefault();if(event.stopImmediatePropagation)event.stopImmediatePropagation();else event.stopPropagation();return;}
  var menu=this.host.querySelector('details[open].huwrep-song-views-menu,details[open].huwrep-session-settings');
  if(menu){menu.open=false;var summary=menu.querySelector('summary');if(summary)summary.focus();event.preventDefault();if(event.stopImmediatePropagation)event.stopImmediatePropagation();else event.stopPropagation();return;}
  if(this.host.classList.contains('huwrep-book-fullscreen')){event.preventDefault();if(event.stopImmediatePropagation)event.stopImmediatePropagation();else event.stopPropagation();this.setFullscreen(false);return;}
 }
 if((this.pager()||this._entries&&this._entries.length>1)&&!event.defaultPrevented&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){
  var target=event.target,tag=String(target&&target.tagName||"").toUpperCase();
  if(!/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(tag)&&!(target&&target.isContentEditable)){
   var delta=/^(ArrowRight|PageDown)$/.test(event.key)||this._pdfPager&&event.key===" "?1:/^(ArrowLeft|PageUp)$/.test(event.key)?-1:0;
   if(delta){event.preventDefault();if(event.stopImmediatePropagation)event.stopImmediatePropagation();else event.stopPropagation();this.turn(delta);return;}
   if(this.pager()&&(event.key==="Home"||event.key==="End")){
    event.preventDefault();event.stopPropagation();var pager=this.pager(),info=pager.info(),spread=info.shown||1;
    pager.go(event.key==="Home"?0:Math.floor(Math.max(0,info.count-1)/spread)*spread,false);return;
   }
  }
 }
 if(event.key==="Escape"&&this.host&&this.host.classList.contains("huwrep-book-fullscreen")){
  this.setFullscreen(false);return;
 }
};
var drawBook=Book.prototype.draw;
Book.prototype.draw=function(){
 var result=drawBook.call(this);
 var host=this.host,self=this;
 if(host){
  var parent=host.parentNode,external=null;
  while(parent&&!external){external=parent.stSongNavigation||null;parent=parent.parentNode;}
  if(external||(!this.pieceTitle&&this._entries&&this._entries.length>1)){
   var nav=el(this.document,'nav','st-ui st-book-nav huwrep-inner-song-nav');
   nav.style.position='static';nav.setAttribute('aria-label','Skift nummer i nodebogen');
   [-1,1].forEach(function(delta){
    var button=btn(self.document,delta<0?'‹ Forrige nummer':'Næste nummer ›',function(){
     if(external)external.move(delta);
     else if(self.changeSong(delta,false)&&self.host.scrollIntoView)self.host.scrollIntoView({block:'start'});
    },delta>0?'st-main':'');
    button.disabled=external?!external.available(delta):!self.adjacentItem(delta);
    nav.appendChild(button);
   });
   host.appendChild(nav);
   if(external)external.mounted();
  }
 }
 this._canonicalSong=this.wiki.getTiddler(name(this.wiki,this.activeItem));
 if(this.host)this.host.playlistMixer=this.mountPlaylistMixer.bind(this);
 this.syncPlaylistMixer();
 return result;
};
Book.prototype.syncPlaylistMixer=function(){
 if(!this.host||!this.getVariable||this.getVariable("currentTiddler")!=="Repertoire – Nodebog")return false;
 var self=this;
 return Array.from(this.document.querySelectorAll('.gw-playlist-mixer[data-active="yes"],.huwrep-playlist-mixer[data-active="yes"]')).some(function(slot){
  if(slot.dataset.set!==self.setlistTitle||slot.dataset.item!==self.activeItem)return false;
  self.mountPlaylistMixer(slot);return true;
 });
};
Book.prototype.mountPlaylistMixer=function(slot){
 if(this.pieceTitle||slot.dataset.set!==this.setlistTitle||slot.dataset.item!==this.activeItem)return null;
 var mixer=this._score&&this._score.getMiniMixer&&this._score.getMiniMixer();
 // A temporary media mixer is destroyed as soon as the score's mixer arrives.
 // Keep the queued click on the playlist until the final mixer can consume it.
 if(!mixer&&this._score&&this._score._playlistMixerPending)return null;
 if(mixer&&this._videoMixer&&mixer!==this._videoMixer){this._videoMixer.destroy();this._videoMixer=null;}
 if(!mixer){
  this._videoMixer=this._videoMixer||require("$:/plugins/huwiki/abc/floating-mixer.js").mount({
   host:this.host,wiki:this.wiki,title:name(this.wiki,this.activeItem),videoOnly:true,initiallyVisible:false
  });
  mixer=this._videoMixer;
 }
 var state=slot.mixerState;
 // The same mixer may be outside its slot because the musician detached it.
 function applyTransportRequests(){
  if(state.detachRequested){state.detachRequested=false;mixer.detach();}
  if(state.playRequested){state.playRequested=false;mixer.togglePlayback();}
  mixer.refreshPlayback();
 }
 if(slot.contains(mixer.element)||(slot.mixer===mixer&&mixer.isFloating())){
  applyTransportRequests();
  return mixer;
 }
 slot.mixer=mixer;
 mixer.setInlineHost(slot,state.mixerDetached);
 var role=this._selectedNotation&&this._selectedNotation.role;
 if(state.mixerTab)mixer.selectTab(state.mixerTab);
 else if(role==="recording"||role==="youtube")mixer.selectTab(role);
 else if(this._score)mixer.selectTab("voices");
 mixer.collapse(!state.expanded);
 if(!state.detachRequested)mixer.show();
 applyTransportRequests();
 return mixer;
};
exports.popupPlacement=popupPlacement;
exports.singlePartNotation=singlePartNotation;
exports["huwiki-repertoire-book"]=Book;
})();
