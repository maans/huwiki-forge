/*\
title: $:/plugins/huwiki/repertoire/playlist-state.js
type: application/javascript
module-type: startup
\*/
exports.name="huwrep-playlist-state";exports.platforms=["browser"];exports.after=["startup"];exports.synchronous=true;exports.startup=function(){
 var active="$:/temp/huwiki/repertoire/active-setlist",last="$:/state/huwiki/repertoire/last-set",wiki=$tw.wiki;
 function remember(){var id=wiki.getTiddlerText(active);if(id&&wiki.getTiddler(id)&&wiki.getTiddlerText(last)!==id)wiki.setText(last,"text",null,id);}
 if(!wiki.getTiddlerText(active)&&wiki.getTiddlerText(last))wiki.setText(active,"text",null,wiki.getTiddlerText(last));
 wiki.addEventListener("change",function(c){if(c[active])remember();});
};
