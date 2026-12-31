/*\
title: $:/plugins/huwiki/file-uploads/media-filter.js
type: application/javascript
module-type: filteroperator

[<currentTiddler>huwikimedia[]]	media tiddlers and addresses shown in the tiddler
\*/
(function(){
"use strict";
exports.huwikimedia=function(source,operator,options){
	var Media=require("$:/plugins/huwiki/file-uploads/media-files.js"),found=[];
	source(function(tiddler,title){if(tiddler){Media.find(options.wiki,title).forEach(function(x){if(found.indexOf(x)<0){found.push(x);}});}});
	return found;
};
})();
