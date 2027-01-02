/*\
title: $:/plugins/huwiki/repertoire/import-dates.js
type: application/javascript
module-type: startup

Give imported tiddlers the dates they lack, so they show up in the wiki's own lists.
\*/
(function(){
"use strict";
exports.name="huwiki-repertoire-import-dates";
exports.platforms=["browser"];
exports.after=["load-modules"];
exports.synchronous=true;
exports.withDates=function(tiddler,wiki,now){
 var fields=tiddler&&tiddler.fields;
 if(!fields||!fields.title||/^\$:\//.test(fields.title)||(fields.created&&fields.modified))return tiddler;
 var old=wiki.getTiddler(fields.title),modified=fields.modified||now;
 return new $tw.Tiddler(tiddler,{created:fields.created||(old&&old.fields.created)||modified,modified:modified});
};
exports.startup=function(){
 $tw.hooks.addHook("th-importing-tiddler",function(tiddler){
  return exports.withDates(tiddler,$tw.wiki,new Date());
 });
};
})();
