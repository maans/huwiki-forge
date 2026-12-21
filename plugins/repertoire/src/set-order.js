/*\
title: $:/plugins/huwiki/repertoire/set-order.js
type: application/javascript
module-type: library
\*/
"use strict";
var model=require("$:/plugins/huwiki/repertoire/model.js");
exports.read=function(wiki,title){
 var set=wiki.getTiddler(title);
 if(!set||set.fields["repertoire-kind"]!=="setlist")return null;
 return {items:model.entries(wiki,title),fields:typeof set.getFieldStrings==="function"?set.getFieldStrings({exclude:["list","modified","modifier"]}):Object.fromEntries(Object.entries(set.fields).filter(function(kv){return !["list","modified","modifier"].includes(kv[0]);}))};
};
exports.isReorder=function(previous,next){
 if(!previous||!next||previous.items.length!==next.items.length||
    !next.items.some(function(item,i){return item!==previous.items[i];}))return false;
 var members=new Set(previous.items);
 if(members.size!==next.items.length||!next.items.every(function(item){return members.delete(item);}))return false;
 var keys=Object.keys(previous.fields);
 return keys.length===Object.keys(next.fields).length&&keys.every(function(key){return previous.fields[key]===next.fields[key];});
};
