/*\
title: $:/plugins/huwiki/abc/tempo-saving.js
type: application/javascript
module-type: startup

When the Q: line of a tune is edited, let the rest of the wiki follow it.
\*/
(function(){
'use strict';
exports.name='huwiki-abc-tempo-saving';
exports.platforms=['browser'];
exports.after=['load-modules'];
exports.synchronous=true;
exports.startup=function(){
 $tw.hooks.addHook('th-saving-tiddler',function(next,draft){
  try{
   var of=draft&&draft.fields&&draft.fields['draft.of'];
   return of?require('$:/plugins/huwiki/abc/tempo.js').edited($tw.wiki,next,$tw.wiki.getTiddler(of)):next;
  }catch(error){return next;}
 });
};
})();
