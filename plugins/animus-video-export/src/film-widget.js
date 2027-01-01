/*\
title: $:/plugins/huwiki/animus-video-export/film-widget.js
type: application/javascript
module-type: widget
\*/
(function(){
"use strict";
// "Download the film" under a film that was saved beside the wiki.
var Widget=require("$:/core/modules/widgets/widget.js").widget,Save=require("$:/plugins/huwiki/animus-video-export/wiki-save.js");
function Film(node,options){this.initialise(node,options);}
Film.prototype=new Widget();
Film.prototype.render=function(parent,next){
 this.parentDomNode=parent;this.computeAttributes();
 var self=this,wiki=this.wiki,title=this.getVariable("currentTiddler"),da=wiki.getTiddlerText("$:/language","").indexOf("$:/languages/da")===0,doc=this.document;
 var box=doc.createElement("p"),button=doc.createElement("button"),size=Number((wiki.getTiddler(title)||{fields:{}}).fields["drive-file-size"]),say=doc.createElement("span");
 box.className="huw-film-download";button.type="button";button.textContent=(da?"Hent filmen":"Download the film")+(size?" ("+(size<1e6?"1":Math.round(size/1e6))+" MB)":"");
 say.setAttribute("role","status");box.appendChild(button);box.appendChild(say);
 button.onclick=function(){
  var tiddler=wiki.getTiddler(title);if(!tiddler)return;
  button.disabled=true;say.textContent=da?" Henter …":" Downloading …";
  Save.download(tiddler).then(function(){say.textContent="";},function(error){
   say.textContent=da?" Filmen kunne ikke hentes her. ":" The film could not be downloaded here. ";
   if(error.drive){var a=doc.createElement("a");a.href=error.drive;a.target="_blank";a.rel="noopener";a.textContent=da?"Åbn den på Drev ↗":"Open it on Drive ↗";say.appendChild(a);}
  }).then(function(){button.disabled=false;});
 };
 parent.insertBefore(box,next);this.domNodes.push(box);
};
Film.prototype.refresh=function(changed){
 if(changed["$:/language"]||changed[this.getVariable("currentTiddler")]){this.refreshSelf();return true;}
 return false;
};
exports["animus-film-download"]=Film;
})();
