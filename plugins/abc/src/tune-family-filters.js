/*\
title: $:/plugins/huwiki/abc/tune-family-filters.js
type: application/javascript
module-type: filteroperator

[[EG Blues]huwabctune[]]	the tune and everything that belongs to it
[[EG Blues]huwabctune:viewof[]]	the tunes it is shown under
\*/
(function(){
'use strict';
exports.huwabctune=function(source,operator,options){
 var Family=require('$:/plugins/huwiki/abc/tune-family.js'),result=[];
 source(function(tiddler,title){(operator.suffix==='viewof'?Family.viewOf:Family.parts)(options.wiki,title).forEach(function(x){if(result.indexOf(x)<0)result.push(x);});});
 return result;
};
})();
