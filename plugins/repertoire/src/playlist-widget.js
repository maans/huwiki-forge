/*\
title: $:/plugins/huwiki/repertoire/playlist-widget.js
type: application/javascript
module-type: widget
\*/
"use strict";
var Widget=require("$:/core/modules/widgets/widget.js").widget;
var model=require("$:/plugins/huwiki/repertoire/model.js");
var playbackFeedback=require("$:/plugins/huwiki/abc/playback-feedback.js");
var active="$:/temp/huwiki/repertoire/active-setlist", book="Repertoire – Nodebog";
var request="$:/temp/huwiki/repertoire/playlist-item",last="$:/state/huwiki/repertoire/last-set";
var playlistState=new WeakMap();
function Playlist(parseTreeNode,options){this.initialise(parseTreeNode,options);}
Playlist.prototype=new Widget();
Playlist.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();this.execute();
 var self=this,w=this.wiki,doc=this.document;
 var sets=model.collections(w).filter(function(t){return t.fields["repertoire-kind"]==="setlist";});
 this.set=[w.getTiddlerText(active),w.getTiddlerText(last)].find(function(id){return sets.some(function(t){return t.fields.title===id;});})||(sets[0]&&sets[0].fields.title);
 var root=doc.createElement("section");root.className="huwrep-playlist";parent.insertBefore(root,next);this.domNodes.push(root);
 function add(tag,parent,text){var el=doc.createElement(tag);if(text)el.textContent=text;parent.appendChild(el);return el;}
 if(!this.set){add("p",root,"Ingen sætlister endnu.");return;}
 var set=this.set,rows=[],entries=model.entries(w,set),attachActive;
 this._order=model.readSetOrder(w,set);
 var rowsByItem=new Map();
 var state=playlistState.get(w);
 if(!state||state.set!==set){state={set:set,activeItem:null,items:new Map()};playlistState.set(w,state);}
 state.items.forEach(function(_,id){if(entries.indexOf(id)<0)state.items.delete(id);});
 var editable=w.getTiddler(set).fields['repertoire-kind']==='setlist';
 var dragTools=require('$:/core/modules/utils/dom/dragndrop.js');
 var dropTargets=[];
 function moveItem(id,before,redock){
  var list=model.entries(w,set);
  if(list.indexOf(id)<0)return;
  var slot=Array.from(root.querySelectorAll('.huwrep-playlist-mixer')).find(function(el){return el.dataset.item===id;});
  if(redock&&slot&&slot.mixer&&slot.mixer.isFloating())slot.mixer.setInlineHost(slot);
  if(id===before)return;
  var updated=list.filter(function(item){return item!==id;});
  var index=before?updated.indexOf(before):updated.length;
  if(index<0)return;
  updated.splice(index,0,id);
  if(updated.some(function(item,i){return item!==list[i];}))model.setEntries(w,set,updated);
 }
 function markTarget(x,y){
  var found=null;
  var sides=root.getBoundingClientRect();
  if(x>=sides.left&&x<=sides.right&&y>=sides.top&&y<=sides.bottom+20){
   found=dropTargets.find(function(target){
    var box=target.line.getBoundingClientRect();
    var next=target.line.nextElementSibling;
    var bottom=next?next.getBoundingClientRect().top+next.getBoundingClientRect().height/2:box.bottom+20;
    return y>=box.top&&y<bottom;
   });
   if(!found&&dropTargets.length){
    found=dropTargets.find(function(target){
     var next=target.line.nextElementSibling;
     return !next||y<next.getBoundingClientRect().top+next.getBoundingClientRect().height/2;
    })||dropTargets[dropTargets.length-1];
   }
  }
  dropTargets.forEach(function(target){target.line.style.borderColor=target===found?'#176b60':'transparent';});
  return found;
 }
 function grip(element,item){
  element.playlistDrop={markTarget:markTarget,moveItem:moveItem};
  if(element.dataset.huwrepReorder===item)return;
  element.dataset.huwrepReorder=item;
  element.addEventListener('dragend',function(){element.playlistDrop.markTarget(Infinity,Infinity);});
  element.title='Træk for at flytte i sættet';
  element.setAttribute('aria-label',element.title);
  element.style.touchAction='none';element.style.userSelect='none';element.style.webkitUserSelect='none';
  var input=doc.defaultView&&doc.defaultView.navigator||{};
  var pointerDrag=/iPad|iPhone|iPod/.test(input.userAgent)||input.maxTouchPoints>1&&/Mac/.test(input.platform);
  if(!pointerDrag)dragTools.makeDraggable({domNode:element,widget:self,dragTiddlerFn:function(){return item;}});
  element.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');
  element.addEventListener('keydown',function(event){
   if(!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;
   var items=model.entries(w,set),at=items.indexOf(item);
   if(at<0||event.key==='ArrowUp'&&at===0||event.key==='ArrowDown'&&at===items.length-1)return;
   event.preventDefault();
   element.playlistDrop.moveItem(item,event.key==='ArrowUp'?items[at-1]:items[at+2]||null,false);
  });
  element.addEventListener('selectstart',function(event){event.preventDefault();});
  element.addEventListener('contextmenu',function(event){if(pointerDrag)event.preventDefault();});
  var touch=null;
  element.addEventListener('pointerdown',function(event){
   if(event.button!==0||!pointerDrag&&event.pointerType!=='touch'&&event.pointerType!=='pen')return;
   var selection=doc.getSelection();
   if(selection)selection.removeAllRanges();
   event.preventDefault();
   touch={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
   element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove',function(event){
   if(!touch||touch.id!==event.pointerId)return;
   touch.moved=touch.moved||Math.hypot(event.clientX-touch.x,event.clientY-touch.y)>=8;
   if(touch.moved){event.preventDefault();element.playlistDrop.markTarget(event.clientX,event.clientY);}
  });
  function finish(event){
   if(!touch||touch.id!==event.pointerId)return;
   var drop=element.playlistDrop;
   var target=touch.moved&&event.type==='pointerup'&&drop.markTarget(event.clientX,event.clientY);
   touch=null;drop.markTarget(Infinity,Infinity);
   if(target)drop.moveItem(item,target.before,!!element.closest('.huwabc-mini-mixer--floating'));
  }
  element.addEventListener('pointerup',finish);
  element.addEventListener('pointercancel',finish);
  element.addEventListener('lostpointercapture',finish);
 }
 function target(parent,before){
  var line=add('div',parent);
  line.style.cssText='min-height:12px;border-top:3px solid transparent;';
  dropTargets.push({line:line,before:before});
  return line;
 }
 // Native mouse dragging uses the same row midpoints as touch and pen.
 if(editable){
  function dragSource(){
   var el=$tw.dragInProgress;
   return el&&el.dataset&&el.dataset.huwrepReorder&&el.playlistDrop&&el.playlistDrop.moveItem===moveItem?el:null;
  }
  function clearMark(){markTarget(Infinity,Infinity);}
  root.addEventListener('dragover',function(e){
   if(!dragSource())return;
   e.preventDefault();e.stopPropagation();
   if(e.dataTransfer)e.dataTransfer.dropEffect='move';
   markTarget(e.clientX,e.clientY);
  },true);
  root.addEventListener('dragleave',function(e){
   if(!e.relatedTarget||!root.contains(e.relatedTarget))clearMark();
  });
  root.addEventListener('drop',function(e){
   var src=dragSource();if(!src)return;
   e.preventDefault();e.stopPropagation();
   var dest=markTarget(e.clientX,e.clientY);clearMark();
   if(dest)moveItem(src.dataset.huwrepReorder,dest.before,!!src.closest('.huwabc-mini-mixer--floating'));
  },true);
 }
 var picker=add('select',root);picker.setAttribute('aria-label','Vælg playliste');picker.style.cssText='width:100%;margin:0 0 10px;padding:7px;border-radius:6px';
 sets.forEach(function(rec){var opt=add('option',picker,rec.fields.name||rec.fields.title);opt.value=rec.fields.title;opt.selected=opt.value===set;});
 picker.onchange=function(){w.setText(active,'text',null,picker.value);};

 function choose(item){
  w.setText(active,"text",null,set);
  w.setTiddlerData(request,{set:set,item:item,at:Date.now()});
  self.dispatchEvent({type:"tm-navigate",navigateTo:book,navigateFromNode:self,navigateFromTitle:self.getVariable("currentTiddler")});
  var changed={};changed[request]={modified:true};changed["$:/StoryList"]={modified:true};changed[model.readingPreferenceTitle(set)]={modified:true};$tw.rootWidget.refresh(changed);
 }
 entries.forEach(function(item){
  var entry=w.getTiddler(item);var source=entry&&w.getTiddler(entry.fields["music-title"]||item);if(!source)return;
  var title=source.fields.title,views=model.availableViews(w,source);
  var line=editable?target(root,item):null;
  var row=add("div",root);row.className="huwrep-playlist-row";
  rowsByItem.set(item,line?[line,row]:[row]);
  var head=add("div",row);head.className="huwrep-playlist-head huwabc-mini-mixer-header";
  if(editable){
   var handle=add("button",head,"↕");handle.type="button";handle.className="huwrep-playlist-grip";grip(handle,item);
  }
  var toggle=add("button",head,title);toggle.type="button";toggle.className="huwabc-mini-mixer-title";
  var detach=add("button",head);detach.type="button";detach.className="huwabc-mini-mixer-detach huwrep-playlist-detach";
  detach.title="Frigør mixeren, så den kan flyttes";detach.setAttribute("aria-label",detach.title);
  detach.appendChild(require("$:/plugins/huwiki/abc/floating-mixer.js").detachIcon(doc));
  var play=add("button",head);play.type="button";play.className="huwabc-mini-mixer-play";
  var playIcon=add("span",play,"▶");playIcon.setAttribute("aria-hidden","true");
  var slot=add("div",row);slot.className="huwrep-playlist-mixer";
  slot.dataset.set=set;slot.dataset.item=item;
  if(!state.items.has(item))state.items.set(item,{});
  var itemState=slot.mixerState=state.items.get(item);
  if(editable){
   slot.bindMixerGrip=function(element){grip(element,item);};
  }
  var body=add("div",row);body.className="huwrep-playlist-view";
  var label=add("label",body,"Visning "),select=add("select",label);
  body.hidden=true;toggle.setAttribute("aria-expanded","false");
  slot.showPlaybackState=function(playing,busy){
   playIcon.textContent=playing?"⏸":"▶";
   play.title=(playing?"Pause":"Afspil")+" · "+title;
   play.setAttribute("aria-label",play.title);
   play.setAttribute("aria-pressed",String(playing));
   playbackFeedback.update(play,busy||itemState.playRequested,{language:"da",caption:title});
  };
  slot.showPlaybackState(false,false);
  var current=model.presentation(w,set,item);
  views.forEach(function(view){var opt=add("option",select,view.label||view.role);opt.value=view.role;opt.selected=view.role===current.role;});
  function expand(on){
   itemState.expanded=on;
   body.hidden=!on;
   toggle.setAttribute("aria-expanded",String(on));
   if(slot.mixer)slot.mixer.collapse(!on);
  }
  function attach(){
   var host=Array.from(doc.querySelectorAll(".huwrep-book")).find(function(bookHost){
    var frame=bookHost.closest(".tc-tiddler-frame");
    return frame&&frame.getAttribute("data-tiddler-title")===book&&bookHost.playlistMixer;
   });
   var mixer=host&&host.playlistMixer(slot);
   if(mixer)slot.mixer=mixer;
   return mixer;
  }
  slot.requestMixerToggle=function(open){expand(open);if(open)choose(item);};
  rows.push(function(){if(state.activeItem!==item){itemState.playRequested=false;expand(false);slot.dataset.active="no";}});
  function activate(open,navigate){
   state.activeItem=item;
   rows.forEach(function(close){close();});
   slot.dataset.active="yes";expand(open);
   if(!navigate){var mixer=attach();if(mixer)return mixer;}
   choose(item);
   return attach();
  }
  if(state.activeItem===item){
   slot.dataset.active="yes";expand(!!itemState.expanded);
   attachActive=attach;
  }
  toggle.onclick=function(){activate(true,true);};
  detach.onclick=function(){itemState.detachRequested=true;activate(true,false);};
  select.onchange=function(){model.setReadingPresentation(w,set,item,select.value);choose(item);attach();};
  play.onclick=function(){
   if(itemState.playRequested){itemState.playRequested=false;slot.showPlaybackState(false,false);return;}
   itemState.playRequested=true;
   slot.showPlaybackState(false,true);
   activate(false,false);
  };

 });
 var tail=editable&&entries.length?target(root,null):null;
 this._reorderRows=function(items){
  var nodes=items.flatMap(function(item){return rowsByItem.get(item)||[];});
  var activeNodes=rowsByItem.get(state.activeItem);
  var held=activeNodes&&activeNodes[activeNodes.length-1];
  var pivot=nodes.indexOf(held),before=pivot<0?tail:held;
  for(var i=(pivot<0?nodes.length:pivot)-1;i>=0;i--){
   var node=nodes[i];
   if(node.nextSibling!==before)root.insertBefore(node,before);
   before=node;
  }
  if(pivot>=0){
   var after=held;
   for(var j=pivot+1;j<nodes.length;j++){
    var next=nodes[j];
    if(after.nextSibling!==next)root.insertBefore(next,after.nextSibling);
    after=next;
   }
  }
  var positions=new Map(items.map(function(item,index){return [item,index];}));
  positions.set(null,items.length);
  dropTargets.sort(function(a,b){return positions.get(a.before)-positions.get(b.before);});
 };
 if(!entries.length)add("p",root,"Sættet er tomt.");
 if(attachActive)attachActive();
};
Playlist.prototype.refresh=function(changed){
 if(changed[model.readingPreferenceTitle(this.set)]){
  var wiki=this.wiki,set=this.set;
  this.domNodes[0].querySelectorAll('.huwrep-playlist-mixer').forEach(function(slot){
   var menu=slot.nextElementSibling.querySelector('select');
   var role=model.presentation(wiki,set,slot.dataset.item).role;
   if(menu&&Array.from(menu.options).some(function(o){return o.value===role;}))menu.value=role;
  });
 }
 var needsRender=(changed[active]&&this.wiki.getTiddlerText(active)!==this.set)||
  Object.keys(changed).some(function(k){return k.indexOf("Repertoire/Poster/")===0;});
 if(!needsRender&&changed[this.set]&&this._reorderRows){
  var next=model.readSetOrder(this.wiki,this.set);
  if(model.isSetReorder(this._order,next)){
   this._reorderRows(next.items);
   this._order=next;
   return true;
  }
 }
 if(needsRender||changed[this.set]){this.refreshSelf();return true;}
 return false;
};
exports["huwiki-repertoire-playlist"]=Playlist;
